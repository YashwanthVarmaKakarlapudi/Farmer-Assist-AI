FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY voice-agent/requirements.txt ./voice-agent/requirements.txt
RUN pip install --no-cache-dir -r voice-agent/requirements.txt

COPY dashboard ./dashboard
COPY voice-agent ./voice-agent

EXPOSE 8000

CMD ["sh", "-c", "uvicorn mobile_agent:app --app-dir voice-agent --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*' --ws-max-size 4096 --ws-max-queue 8"]
