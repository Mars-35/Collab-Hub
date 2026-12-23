FROM python:3.11-slim

WORKDIR /app

COPY server_fastapi/requirements.txt ./server_fastapi/requirements.txt
RUN pip install --no-cache-dir -r ./server_fastapi/requirements.txt

COPY server_fastapi ./server_fastapi
COPY frontend ./frontend

WORKDIR /app/server_fastapi
EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
