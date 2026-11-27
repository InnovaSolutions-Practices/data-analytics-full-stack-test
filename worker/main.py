import csv
import hashlib
import io
import json
import time
from typing import Optional

from fastapi import FastAPI, File, Form, UploadFile

app = FastAPI(title="File Analytics Worker", version="1.0.0")


def _format_bytes(num_bytes: int) -> str:
    """Format byte size into a compact human-readable string."""
    if num_bytes < 1024:
        return f"{num_bytes} B"
    if num_bytes < 1024 * 1024:
        return f"{num_bytes / 1024:.1f} KB"
    return f"{num_bytes / (1024 * 1024):.2f} MB"


def _analyze_csv(text: str) -> tuple[dict, str]:
    """Compute row count, column count, and sample column names for CSV content."""
    reader = csv.reader(io.StringIO(text))
    rows = list(reader)
    if not rows:
        return {"file_type": "csv", "rows": 0, "columns": 0, "column_names": []}, "CSV: empty file"

    headers = [h.strip() for h in rows[0]]
    data_rows = max(len(rows) - 1, 0)
    col_count = len(headers)
    preview_cols = ", ".join(headers[:4]) + ("..." if col_count > 4 else "")
    analytics = {
        "file_type": "csv",
        "rows": data_rows,
        "columns": col_count,
        "column_names": headers[:10],
    }
    summary = f"CSV: {data_rows:,} rows x {col_count} cols ({preview_cols})"
    return analytics, summary


def _analyze_json(text: str) -> tuple[dict, str]:
    """Compute item/key counts for JSON content."""
    parsed = json.loads(text)
    if isinstance(parsed, list):
        analytics = {"file_type": "json", "kind": "array", "items": len(parsed)}
        summary = f"JSON array: {len(parsed):,} items"
    elif isinstance(parsed, dict):
        keys = list(parsed.keys())
        analytics = {"file_type": "json", "kind": "object", "keys": len(keys), "sample_keys": keys[:5]}
        summary = f"JSON object: {len(keys)} keys"
    else:
        analytics = {"file_type": "json", "kind": type(parsed).__name__}
        summary = f"JSON value ({type(parsed).__name__})"
    return analytics, summary


@app.get("/health")
def health() -> dict:
    """Health check endpoint for Docker Compose and backend service."""
    return {"status": "online", "service": "analytics-worker"}


@app.post("/analyze")
async def analyze_file(
    file: UploadFile = File(...),
    file_name: Optional[str] = Form(None),
    mime_type: Optional[str] = Form(None),
) -> dict:
    """Inspect an uploaded file and return real structural/content analytics."""
    started = time.perf_counter()
    raw = await file.read()
    name = (file_name or file.filename or "unknown").strip()
    effective_mime = (mime_type or file.content_type or "application/octet-stream").lower()
    sha256_short = hashlib.sha256(raw).hexdigest()[:10]
    size_bytes = len(raw)

    analytics: dict = {"size_bytes": size_bytes, "sha256": sha256_short}
    detail_summary = f"Binary ({_format_bytes(size_bytes)})"

    is_binary = b"\x00" in raw[:4096]
    if not is_binary:
        try:
            text = raw.decode("utf-8")
        except UnicodeDecodeError:
            text = raw.decode("latin-1")

        lower_name = name.lower()
        if lower_name.endswith(".csv") or "csv" in effective_mime:
            try:
                csv_stats, detail_summary = _analyze_csv(text)
                analytics.update(csv_stats)
            except csv.Error:
                lines = len(text.splitlines())
                analytics.update({"file_type": "text", "lines": lines})
                detail_summary = f"Text: {lines:,} lines"
        elif lower_name.endswith(".json") or "json" in effective_mime:
            try:
                json_stats, detail_summary = _analyze_json(text)
                analytics.update(json_stats)
            except json.JSONDecodeError:
                lines = len(text.splitlines())
                analytics.update({"file_type": "text", "lines": lines})
                detail_summary = f"Text: {lines:,} lines"
        else:
            lines = len(text.splitlines())
            words = len(text.split())
            analytics.update({"file_type": "text", "lines": lines, "words": words})
            detail_summary = f"Text: {lines:,} lines, {words:,} words"
    else:
        analytics["file_type"] = "binary"

    elapsed_ms = round((time.perf_counter() - started) * 1000, 1)
    analytics["duration_ms"] = elapsed_ms
    summary = f"{detail_summary} | SHA-256: {sha256_short} | {elapsed_ms}ms"

    return {
        "success": True,
        "summary": summary,
        "analytics": analytics,
    }
