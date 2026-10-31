# @zoo-v5/service

FastAPI + Pydantic v2 implementation of [`docs/api-contract.md`](../../docs/api-contract.md).

## Setup

```bash
# recommended
uv pip install -e .

# or
python3 -m pip install -e .
```

## Run

```bash
pnpm dev          # from repo root (via package.json script)
python3 -m uvicorn zoo_service.main:app --reload --host 127.0.0.1 --port 43124
```

The former Hono (Node) stub was removed after API contract v0.2 approval.
