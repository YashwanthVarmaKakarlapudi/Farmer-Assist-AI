import os
import sys
import tempfile
import unittest
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi import WebSocketDisconnect
from fastapi.testclient import TestClient

VOICE_AGENT_DIR = Path(__file__).resolve().parent
if str(VOICE_AGENT_DIR) not in sys.path:
    sys.path.insert(0, str(VOICE_AGENT_DIR))

import admin
import agriculture
import firebase_sync
import mobile_agent
import sessions


class AgricultureTests(unittest.IsolatedAsyncioTestCase):
    async def test_mandi_without_verifiable_source_never_returns_a_price(self):
        with patch.dict(os.environ, {"DATA_GOV_API_KEY": ""}), patch(
            "agriculture.fetch", new=AsyncMock(return_value=({"data": []}, "test-time"))
        ):
            result = await agriculture.execute("market", {"commodity": "Tomato", "district": "Guntur"})
        self.assertEqual(result["status"], "unavailable")
        self.assertNotIn("records", result)

    async def test_market_validates_price_and_reports_freshness(self):
        today = datetime.now(agriculture.INDIA).strftime("%d/%m/%Y")
        rows = [
            {"commodity": "Tomato", "market": "Tenali", "variety": "Local", "arrival_date": today,
             "min_price": "100", "modal_price": "120", "max_price": "140"},
            {"commodity": "Tomato", "market": "Tenali", "arrival_date": today,
             "min_price": "210", "modal_price": "200", "max_price": "300"},
        ]
        with patch.dict(os.environ, {"DATA_GOV_API_KEY": "test"}), patch(
            "agriculture.fetch", new=AsyncMock(return_value=({"records": rows}, "test-time"))
        ):
            result = await agriculture.execute("market", {"commodity": "Tomato", "district": "Guntur"})
        self.assertEqual(result["status"], "ok")
        self.assertEqual(len(result["records"]), 1)
        self.assertEqual(result["records"][0]["days_old"], 0)
        self.assertEqual(result["unit"], "INR per quintal (100 kg)")

    async def test_ambiguous_weather_does_not_use_first_match(self):
        matches = {"results": [{"name": "Town", "admin2": "District A"}, {"name": "Town", "admin2": "District B"}]}
        with patch("agriculture.fetch", new=AsyncMock(return_value=(matches, "test-time"))) as get:
            result = await agriculture.execute("weather", {"place": "Town"})
        self.assertEqual(result["status"], "clarify")
        self.assertEqual(get.await_count, 1)

    async def test_crop_saturation_ranks_soil_matched_safer_crops(self):
        sample_ctx = {
            "districtCrops": {
                "eluru": {
                    "tomato": {"apiAcres": 185, "voiceAcres": 5},
                    "chilli": {"apiAcres": 70, "voiceAcres": 0},
                }
            },
            "marketMeta": {"sourceLabel": "MoA APY District Baseline"},
        }
        with patch("firebase_sync.fetch_dashboard_context", new=AsyncMock(return_value=sample_ctx)):
            result = await agriculture.execute("crop_saturation", {"crop": "tomato", "location": "Eluru"})
        self.assertEqual(result["status"], "ok")
        self.assertEqual(result["district_id"], "eluru")
        self.assertEqual(result["selected_crop"]["apiAcres"], 185)
        self.assertEqual(result["selected_crop"]["voiceAcres"], 5)
        self.assertEqual(result["selected_crop"]["saturationPct"], 95)
        self.assertEqual(result["selected_crop"]["riskLevel"], "WATCH")
        self.assertEqual(result["selected_crop"]["mspLabel"], "No Govt MSP")
        self.assertEqual(result["recommended_safer_crops"][0]["name"], "Chilli")

    async def test_log_sowing_intent_updates_district_crop_acres_and_records(self):
        with patch("firebase_sync.increment_district_crop_voice_acres", new=AsyncMock(return_value={"apiAcres": 140, "voiceAcres": 5})) as inc_mock, \
             patch("firebase_sync.rtdb_post", new=AsyncMock(return_value="-NtestKey")), \
             patch("firebase_sync.set_live_call", new=AsyncMock(return_value=True)):
            result = await agriculture.execute("log_sowing_intent", {"crop": "Oil Palm", "acres": "5", "village": "Pothavarappadu"})
        self.assertEqual(result["status"], "ok")
        self.assertEqual(result["record_id"], "-NtestKey")
        self.assertEqual(result["logged"]["districtId"], "eluru")
        self.assertEqual(result["logged"]["cropKey"], "oil_palm")
        self.assertEqual(result["logged"]["village"], "Pothavarappadu")
        inc_mock.assert_awaited_once_with("eluru", "oil_palm", 5, base_api_acres=140)
        self.assertEqual(result["updated_crop_status"]["voiceAcres"], 5)
        self.assertEqual(result["updated_crop_status"]["saturationPct"], 56)

    async def test_soil_advisory_and_farmer_profile_read_firebase(self):
        mock_sg_payload = {
            "properties": {
                "layers": [
                    {"name": "phh2o", "depths": [{"values": {"mean": 79}}]},
                    {"name": "clay", "depths": [{"values": {"mean": 460}}]},
                    {"name": "sand", "depths": [{"values": {"mean": 260}}]},
                    {"name": "silt", "depths": [{"values": {"mean": 280}}]},
                    {"name": "soc", "depths": [{"values": {"mean": 75}}]},
                ]
            }
        }
        with patch("firebase_sync.rtdb_get", new=AsyncMock(side_effect=[
            {"rootMoisturePct": 28, "irrigationStatus": "LIGHT_WATER"},
            {"tempC": 31, "sprayStatus": "GO"},
        ])), patch("httpx.AsyncClient.get", new=AsyncMock(return_value=SimpleNamespace(
            status_code=200,
            raise_for_status=lambda: None,
            json=lambda: mock_sg_payload,
        ))):
            soil_res = await agriculture.execute("soil_advisory", {"location": "Guntur"})
        self.assertEqual(soil_res["status"], "ok")
        self.assertEqual(soil_res["district_name"], "Guntur")
        self.assertEqual(soil_res["soil_type"], "Black Cotton Soil (Regur)")
        self.assertEqual(soil_res["soil"]["ph"], 7.9)
        self.assertEqual(soil_res["soil"]["clayPct"], 46.0)
        self.assertEqual(soil_res["soil"]["irrigationStatus"], "LIGHT_WATER")

        with patch("firebase_sync.rtdb_get", new=AsyncMock(return_value={
            "1001": {"name": "Rama Rao", "village": "Pothavarappadu", "eCropVerified": True}
        })):
            farmer_res = await agriculture.execute("farmer_profile", {"farmer_id": "1001"})
        self.assertEqual(farmer_res["status"], "ok")
        self.assertEqual(farmer_res["profile"]["name"], "Rama Rao")

    async def test_regional_market_guide_district_apmc_and_fuzzy_village_resilience(self):
        sample_gov = [
            {"commodity": "Maize", "market": "Eluru", "district": "Eluru", "state": "Andhra Pradesh",
             "min_price": 2200, "modal_price": 2290, "max_price": 2350, "report_date": "2026-12-07", "days_old": 0},
            {"commodity": "Chilli", "market": "Guntur", "district": "Guntur", "state": "Andhra Pradesh",
             "min_price": 13500, "modal_price": 14500, "max_price": 15200, "report_date": "2026-12-07", "days_old": 0},
        ]
        with patch("firebase_sync.rtdb_get", new=AsyncMock(return_value=None)), \
             patch("agriculture._fetch_ap_gov_records", new=AsyncMock(return_value=sample_gov)), \
             patch("firebase_sync.set_live_call", new=AsyncMock(return_value=True)):
            guide = await agriculture.execute("regional_market_guide", {"location": "Pothavarappadu"})
        self.assertEqual(guide["status"], "ok")
        self.assertEqual(guide["district_id"], "eluru")
        self.assertEqual(guide["district_name"], "Eluru")
        by_key = {c["cropKey"]: c for c in guide["major_crops"]}
        self.assertEqual(by_key["tomato"]["voiceAcres"], 0)
        self.assertEqual(by_key["maize"]["priceSource"], "District APMC")
        self.assertEqual(by_key["chilli"]["priceSource"], "AP State APMC")
        self.assertEqual(by_key["mango"]["priceSource"], "Ref / Off-Season")
        self.assertEqual(by_key["paddy"]["msp2026_27"], 2441)
        self.assertEqual(by_key["mango"]["mspLabel"], "No Govt MSP")

        async def _slow_gov():
            await agriculture.asyncio.sleep(5)
            return []

        with patch("firebase_sync.rtdb_get", new=AsyncMock(return_value=None)), \
             patch("agriculture._fetch_ap_gov_records", side_effect=_slow_gov), \
             patch("firebase_sync.set_live_call", new=AsyncMock(return_value=True)):
            fuzzy_guide = await agriculture.execute("regional_market_guide", {"location": "potoveripadu gramam"})
        self.assertEqual(fuzzy_guide["status"], "ok")
        self.assertEqual(fuzzy_guide["district_id"], "eluru")


class AdminTests(unittest.TestCase):
    def test_public_app_serves_dashboard_and_protects_ops_admin(self):
        public = TestClient(mobile_agent.app)
        self.assertEqual(public.get("/health").status_code, 200)
        self.assertEqual(public.get("/dashboard/").status_code, 200)
        self.assertEqual(public.get("/ops/dashboard").status_code, 401)
        with patch.dict(os.environ, {"AGRI_ADMIN_TOKEN": "private-test-token"}):
            self.assertEqual(public.get("/ops/dashboard", headers={
                "Authorization": "Bearer private-test-token"
            }).status_code, 200)
            client = TestClient(admin.app)
            self.assertEqual(client.get("/dashboard").status_code, 401)
            self.assertEqual(client.get("/dashboard", headers={
                "Authorization": "Bearer private-test-token"
            }).status_code, 200)

    def test_api_mandi_returns_json_gracefully(self):
        public = TestClient(mobile_agent.app)
        with patch.dict(os.environ, {"DATA_GOV_API_KEY": ""}):
            res = public.get("/api/mandi")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["status"], "unavailable")

    def test_opt_in_persistence_and_deletion(self):
        with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ, {
            "AGRI_DATABASE": str(Path(folder) / "test.sqlite3"), "AGRI_ADMIN_TOKEN": "private-test-token",
        }):
            anonymous = sessions.open_call({"name": "Ignored"}, "Android Chrome")
            sessions.record_transcript(anonymous, "visitor", "private")
            self.assertEqual(anonymous["details"], {})
            self.assertEqual(anonymous["transcripts"], [])
            sessions.close_call(anonymous)

            consented = sessions.open_call({"consent": True, "name": "Demo"}, "Android Chrome")
            sessions.record_transcript(consented, "visitor", "నమస్కారం", finished=True)
            self.assertEqual(consented["language"], "te")
            sessions.close_call(consented)
            client = TestClient(admin.app, headers={"Authorization": "Bearer private-test-token"})
            saved = client.get("/history").json()
            self.assertEqual([item["id"] for item in saved], [consented["id"]])
            self.assertEqual(saved[0]["transcripts"][0]["text"], "నమస్కారం")
            self.assertEqual(client.delete("/history/" + consented["id"]).status_code, 200)
            self.assertEqual(client.get("/history").json(), [])

    def test_firebase_service_account_auth_headers(self):
        with patch.dict(os.environ, {"FIREBASE_SERVICE_ACCOUNT_JSON": ""}):
            firebase_sync._CRED_CACHE.update({"raw": None, "creds": None})
            self.assertEqual(firebase_sync.auth_headers(), {})

        fake_creds = SimpleNamespace(valid=True, token="test-oauth-token")
        with patch.dict(os.environ, {"FIREBASE_SERVICE_ACCOUNT_JSON": '{"type":"service_account","project_id":"demo"}'}), \
             patch("google.oauth2.service_account.Credentials.from_service_account_info", return_value=fake_creds) as loader:
            firebase_sync._CRED_CACHE.update({"raw": None, "creds": None})
            self.assertEqual(firebase_sync.auth_headers(), {"Authorization": "Bearer test-oauth-token"})
            loader.assert_called_once()
        firebase_sync._CRED_CACHE.update({"raw": None, "creds": None})


class LiveCallTests(unittest.IsolatedAsyncioTestCase):
    async def test_done_speaking_flushes_audio_without_ending_call(self):
        websocket = AsyncMock()
        websocket.receive.side_effect = [
            {"type": "websocket.receive", "bytes": b"\x00\x01"},
            {"type": "websocket.receive", "text": "end_of_speech"},
            {"type": "websocket.receive", "bytes": b"\x00\x02"},
            {"type": "websocket.disconnect", "code": 1000},
        ]
        provider = AsyncMock()
        live = mobile_agent.LiveCall()
        with self.assertRaises(WebSocketDisconnect):
            await mobile_agent.forward_microphone(websocket, provider, live)
        sent = [call.kwargs for call in provider.send_realtime_input.await_args_list]
        self.assertEqual(sent[0]["audio"].data, b"\x00\x01")
        self.assertEqual(sent[1], {"audio_stream_end": True})
        self.assertEqual(sent[2]["audio"].data, b"\x00\x02")
        self.assertTrue(live.audio_received)

    async def test_provider_reconnect_preserves_handle_without_repeating_welcome(self):
        live = mobile_agent.LiveCall()
        provider = AsyncMock()
        handles = []

        @asynccontextmanager
        async def connect(*, model, config):
            handles.append(config.session_resumption.handle)
            yield provider

        async def relay(websocket, session, call, live_state):
            if len(handles) == 1:
                live_state.handle = "test-resumption-handle"
                live_state.tool_count = 2
                raise mobile_agent.ReconnectLive
            self.assertEqual(live_state.tool_count, 2)

        websocket = AsyncMock()
        client = SimpleNamespace(live=SimpleNamespace(connect=connect))
        call = sessions.open_call({"consent": False, "language": "te"}, "Android Chrome")
        with patch("mobile_agent.relay", side_effect=relay):
            await mobile_agent.run_live_call(websocket, client, call, "Telugu", live)
        self.assertEqual(handles, [None, "test-resumption-handle"])
        self.assertEqual(provider.send_realtime_input.await_count, 1)
        sessions.close_call(call)


if __name__ == "__main__":
    unittest.main()
