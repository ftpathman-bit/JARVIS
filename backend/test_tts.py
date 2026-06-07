import asyncio
import edge_tts

async def test():
    try:
        c = edge_tts.Communicate(
            text="Hello sir, I am Jarvis.",
            voice="en-GB-RyanNeural",
            rate="+18%",
            volume="+0%",
            pitch="-3Hz",
        )
        chunks = []
        async for chunk in c.stream():
            if chunk["type"] == "audio":
                chunks.append(chunk["data"])
        total = sum(len(c) for c in chunks)
        print(f"SUCCESS: Got {len(chunks)} audio chunks, total {total} bytes")
    except Exception as e:
        print(f"ERROR: {type(e).__name__}: {e}")

asyncio.run(test())
