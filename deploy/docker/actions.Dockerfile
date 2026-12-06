# MAX custom action server image (Option B). Build context: max/
FROM rasa/rasa-sdk:3.5.1
WORKDIR /app
USER root
RUN pip install --no-cache-dir pandas==2.0.3
COPY actions /app/actions
COPY resume.csv /app/resume.csv
USER 1001
