# TRACE AI — Google Cloud Run Deployment Guide

## Prerequisites
- Google Cloud CLI (`gcloud`) authenticated against your GCP project.
- Cloud Run, Artifact Registry, and Secret Manager APIs enabled.
- Firebase project configured (`firebase-applet-config.json` present) and `firestore.rules` deployed.

## 1. Store Gemini API Key Securely in Secret Manager
Never commit `.env` or hardcode `GEMINI_API_KEY` in the Docker image.

```bash
printf '%s' "YOUR_GEMINI_API_KEY" | gcloud secrets create GEMINI_API_KEY --data-file=-
```

## 2. Build & Deploy to Google Cloud Run (`asia-south1`)
```bash
gcloud run deploy trace-ai \
  --source . \
  --region asia-south1 \
  --platform managed \
  --allow-unauthenticated \
  --port 8080 \
  --set-env-vars "NODE_ENV=production" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest"
```

## 3. Post-Deployment Checklist
1. Verify health check endpoint:
   ```bash
   curl https://<YOUR-CLOUD-RUN-URL>/api/health
   ```
   Confirm `"status": "ok"` and `"geminiConfigured": true`.
2. Add your Cloud Run hostname (`*.run.app`) to **Firebase Console -> Authentication -> Settings -> Authorized domains** so Google Sign-In (`signInWithPopup`) succeeds in production.
3. Review `firestore.rules` in Firebase Console before broad campus rollout.
