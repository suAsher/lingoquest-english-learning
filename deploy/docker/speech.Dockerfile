# Private speech checker (faster-whisper + phoneme model). Models are mounted read-only at /models.
# Base images come from our own Aliyun registry (Docker Hub is unreachable from Aliyun mainland).
# Debian packages come over the Aliyun internal network: these files are built on the server only.
ARG REGISTRY=registry.cn-shanghai.aliyuncs.com/ashersu
FROM ${REGISTRY}/python:3.11-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HF_HUB_OFFLINE=1 OMP_NUM_THREADS=2 \
    LINGOQUEST_SPEECH_MODELS=/models
# espeak-ng gives the expected pronunciation of the reference text.
RUN sed -i 's#deb.debian.org#mirrors.cloud.aliyuncs.com#g' /etc/apt/sources.list.d/debian.sources \
 && apt-get update -qq && apt-get install -y -qq --no-install-recommends espeak-ng >/dev/null \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY speech-worker/requirements.lock.txt ./
RUN pip install --no-cache-dir -i https://mirrors.aliyun.com/pypi/simple/ -r requirements.lock.txt
COPY speech-worker/*.py ./
RUN rm -f test_*.py && groupadd -g 10002 speech && useradd -u 10002 -g 10002 -M -s /usr/sbin/nologin speech
USER 10002:10002
CMD ["python", "service.py"]
