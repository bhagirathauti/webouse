"""
AI4Bharat IndicTrans2 FastAPI sidecar for Niventra Health.

Exposes:
  GET  /health
  POST /v1/translate  { "source_lang": "eng_Latn", "target_lang": "hin_Deva", "texts": [...] }

Supports all 22 Eighth Schedule Indian languages (MIT-licensed weights, zero per-char API fees).
"""

from __future__ import annotations

import hmac
import logging
import os
import threading
from typing import List

import torch
from fastapi import Depends, FastAPI, Header, HTTPException
from IndicTransToolkit.processor import IndicProcessor
from pydantic import BaseModel, Field
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO").upper())
logger = logging.getLogger("indictrans2-sidecar")

MODEL_NAME = os.environ.get("INDICTRANS2_MODEL", "ai4bharat/indictrans2-en-indic-dist-200M")
API_KEY = os.environ.get("INDICTRANS2_API_KEY", "").strip()
HF_TOKEN = os.environ.get("HF_TOKEN", "").strip() or None
MAX_BATCH_TEXTS = int(os.environ.get("MAX_BATCH_TEXTS", "64"))
MAX_NEW_TOKENS = int(os.environ.get("MAX_NEW_TOKENS", "256"))

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"

app = FastAPI(title="Niventra IndicTrans2 Sidecar", version="1.0.0")

_lock = threading.Lock()
_tokenizer = None
_model = None
_processor = None


def _ensure_loaded():
    global _tokenizer, _model, _processor
    if _model is not None:
        return
    with _lock:
        if _model is not None:
            return
        logger.info("Loading IndicTrans2 model=%s on device=%s", MODEL_NAME, DEVICE)
        _tokenizer = AutoTokenizer.from_pretrained(
            MODEL_NAME,
            trust_remote_code=True,
            token=HF_TOKEN,
        )
        _model = AutoModelForSeq2SeqLM.from_pretrained(
            MODEL_NAME,
            trust_remote_code=True,
            token=HF_TOKEN,
            torch_dtype=torch.float16 if DEVICE == "cuda" else torch.float32,
        ).to(DEVICE)
        _model.eval()
        _processor = IndicProcessor(inference=True)
        logger.info("IndicTrans2 model loaded successfully.")


def _verify_auth(authorization: str | None = Header(default=None)):
    if not API_KEY:
        return
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    provided = authorization[7:].strip()
    if not hmac.compare_digest(provided, API_KEY):
        raise HTTPException(status_code=403, detail="Invalid bearer token")


class TranslateRequest(BaseModel):
    source_lang: str = Field(..., min_length=5, max_length=16, examples=["eng_Latn"])
    target_lang: str = Field(..., min_length=5, max_length=16, examples=["hin_Deva"])
    texts: List[str] = Field(..., min_length=1, max_length=MAX_BATCH_TEXTS)


class TranslateResponse(BaseModel):
    translations: List[str]
    model: str
    device: str


@app.get("/health")
def health():
    return {
        "ok": True,
        "model": MODEL_NAME,
        "device": DEVICE,
        "loaded": _model is not None,
    }


@app.post("/v1/translate", response_model=TranslateResponse, dependencies=[Depends(_verify_auth)])
def translate(req: TranslateRequest):
    if req.source_lang == req.target_lang:
        return TranslateResponse(translations=req.texts, model=MODEL_NAME, device=DEVICE)

    _ensure_loaded()
    assert _tokenizer is not None and _model is not None and _processor is not None

    with _lock:
        batch = _processor.preprocess_batch(
            req.texts,
            src_lang=req.source_lang,
            tgt_lang=req.target_lang,
        )
        inputs = _tokenizer(
            batch,
            truncation=True,
            padding="longest",
            return_tensors="pt",
            return_attention_mask=True,
        ).to(DEVICE)

        with torch.no_grad():
            generated = _model.generate(
                **inputs,
                use_cache=True,
                min_length=0,
                max_new_tokens=MAX_NEW_TOKENS,
                num_beams=4 if DEVICE == "cuda" else 1,
                num_return_sequences=1,
            )

        decoded = _tokenizer.batch_decode(
            generated,
            skip_special_tokens=True,
            clean_up_tokenization_spaces=True,
        )
        translations = _processor.postprocess_batch(decoded, lang=req.target_lang)

    return TranslateResponse(
        translations=translations,
        model=MODEL_NAME,
        device=DEVICE,
    )
