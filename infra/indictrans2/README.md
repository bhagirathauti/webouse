# AI4Bharat IndicTrans2 Sidecar

Self-hosted translation microservice for **Niventra Health**, powered by MIT-licensed [AI4Bharat IndicTrans2](https://github.com/AI4Bharat/IndicTrans2). Covers **all 22 Eighth Schedule official languages of India** with zero per-character API fees.

## One-time Hugging Face Setup
1. Create a free Hugging Face account and accept the model access terms for:
   - `ai4bharat/indictrans2-en-indic-dist-200M` (recommended lightweight distilled model — ~1 GB RAM, CPU/GPU friendly)
   - *or* `ai4bharat/indictrans2-en-indic-1B` (higher quality, GPU recommended)
2. Create a read-only HF access token and pass it via `HF_TOKEN` when starting the container (never commit the token).

## Run Locally or on VPS

```bash
docker build -t niventra-indictrans2 ./infra/indictrans2

docker run -d \
  --name niventra-indictrans2 \
  -p 127.0.0.1:8000:8000 \
  -e HF_TOKEN=hf_your_read_only_token \
  -e INDICTRANS2_API_KEY=your_long_random_bearer_secret \
  -e INDICTRANS2_MODEL=ai4bharat/indictrans2-en-indic-dist-200M \
  -v indictrans2-models:/models/hf \
  niventra-indictrans2
```

For GPU servers, add `--gpus all` for much faster batch inference (beam search=4 automatically enabled on CUDA; greedy=1 on CPU).

## Connect Niventra Health
Set these environment variables in `.env.local` (or `.env.production`):

```env
TRANSLATION_PROVIDER=indictrans2
INDICTRANS2_URL=http://indictrans2:8000
INDICTRANS2_API_KEY=your_long_random_bearer_secret
TRANSLATION_TIMEOUT_MS=60000
AUTO_TRANSLATE_ENABLED=true
```

## Notes
- In local development without Docker/Python running, leave `TRANSLATION_PROVIDER=mock` so the `pg-boss` worker runs deterministically with zero external dependencies.
- `mock` is strictly rejected in production (`APP_ENV=production`) by `pnpm prod:preflight`.
- The sidecar must only be exposed on your **private Docker/VPC network**, never directly to the public internet.
