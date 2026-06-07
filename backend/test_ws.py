import asyncio
import websockets
import json

async def test():
    async with websockets.connect('ws://127.0.0.1:8000/ws') as ws:
        await ws.send(json.dumps({'type': 'speech', 'text': 'Hello Jarvis', 'lang': 'en-IN'}))
        audio_len = 0
        while True:
            msg = await ws.recv()
            data = json.loads(msg)
            if data.get('type') == 'audio':
                audio_len += len(data.get('data', ''))
                print(f'Got audio! Length: {audio_len}')
            if data.get('type') == 'done':
                print("Done received.")
                break

if __name__ == '__main__':
    asyncio.run(test())
