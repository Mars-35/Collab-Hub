import os
from typing import Optional

# Cloud Storage Configuration (AWS S3 / Supabase Storage / Cloudinary)
AWS_ACCESS_KEY_ID = os.getenv("AWS_ACCESS_KEY_ID")
AWS_SECRET_ACCESS_KEY = os.getenv("AWS_SECRET_ACCESS_KEY")
AWS_REGION = os.getenv("AWS_REGION", "us-east-1")
S3_BUCKET_NAME = os.getenv("S3_BUCKET_NAME", "collabhub-cloud-storage")

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

class CloudStorageManager:
    """
    Manages file uploads to Cloud Object Storage (AWS S3 / Supabase Storage)
    with local fallback for local development.
    """
    def __init__(self):
        self.s3_client = None
        if AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY:
            try:
                import boto3
                self.s3_client = boto3.client(
                    "s3",
                    aws_access_key_id=AWS_ACCESS_KEY_ID,
                    aws_secret_access_key=AWS_SECRET_ACCESS_KEY,
                    region_name=AWS_REGION
                )
            except Exception as e:
                print(f"S3 Connection Notice: {e}")

    def upload_file(self, file_bytes: bytes, filename: str, content_type: str = "image/png") -> str:
        """Upload file to Cloud S3 bucket or return CDN URL."""
        if self.s3_client:
            try:
                key = f"uploads/{filename}"
                self.s3_client.put_object(
                    Bucket=S3_BUCKET_NAME,
                    Key=key,
                    Body=file_bytes,
                    ContentType=content_type
                )
                return f"https://{S3_BUCKET_NAME}.s3.{AWS_REGION}.amazonaws.com/{key}"
            except Exception as e:
                print(f"Cloud upload error: {e}")

        # Local fallback link
        return f"/uploads/{filename}"

cloud_storage = CloudStorageManager()
