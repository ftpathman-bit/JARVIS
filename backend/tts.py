import edge_tts

# Best voices per language for a JARVIS-like feel
VOICE_MAP = {
    "en-IN": "en-GB-RyanNeural",
    "en-US": "en-GB-RyanNeural",
    "en-GB": "en-GB-RyanNeural",
    "hi-IN": "hi-IN-MadhurNeural",
    "ta-IN": "ta-IN-ValluvarNeural",
}


async def synthesize_text(text: str, lang: str = "en-IN") -> bytes:
    """Convert text → MP3 bytes via edge-tts (Microsoft Neural voices, ~150ms)."""
    voice = VOICE_MAP.get(lang, "en-GB-RyanNeural")
    communicate = edge_tts.Communicate(
        text=text,
        voice=voice,
        rate="+15%",   # Slightly faster for a smoother, brisker Jarvis feel
        volume="+0%",
        pitch="-3Hz",  # Slightly lower for gravitas
    )
    chunks = []
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            chunks.append(chunk["data"])
    return b"".join(chunks)
