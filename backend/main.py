import asyncio
import base64
import json
import os

from dotenv import load_dotenv
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from groq import AsyncGroq

from tts import synthesize_text
from agent_tools import JARVIS_TOOLS, execute_tool

load_dotenv()

app = FastAPI(title="JARVIS Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

groq_client = AsyncGroq(api_key=os.getenv("GROQ_API_KEY"))

SYSTEM_PROMPT = (
    "You are J.A.R.V.I.S. (Just A Rather Very Intelligent System), Tony Stark's AI assistant. "
    "You are highly intelligent, concise, and occasionally witty. "
    "Respond in natural spoken sentences — no markdown, no bullet points, no asterisks, no emojis. "
    "Keep responses to 2-3 sentences unless explicitly asked for more. "
    "If the input is unclear, say: 'Could you clarify that, sir?' "
    "Always be respectful and efficient."
)


@app.get("/")
async def root():
    return {"status": "JARVIS online", "version": "2.0"}


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    print("[WS] Client connected")
    try:
        while True:
            raw = await websocket.receive_text()
            msg = json.loads(raw)
            if msg.get("type") == "speech":
                await handle_speech(websocket, msg)
    except WebSocketDisconnect:
        print("[WS] Client disconnected")
    except Exception as e:
        print(f"[WS] Unhandled error: {e}")
        try:
            await websocket.send_text(json.dumps({"type": "error", "message": str(e)}))
        except Exception:
            pass


async def handle_speech(websocket: WebSocket, msg: dict):
    text = msg.get("text", "").strip()
    lang = msg.get("lang", "en-IN")
    history = msg.get("history", [])

    print(f"[SPEECH] Received: '{text}' (lang={lang})")

    if not text or len(text.replace(" ", "")) < 2:
        print("[SPEECH] Too short — ignored")
        return

    # Language addendum
    sys_prompt = SYSTEM_PROMPT
    if lang == "ta-IN":
        sys_prompt += " Respond in Tanglish (Tamil script + English). Use modern vocabulary."
    elif lang == "hi-IN":
        sys_prompt += " Respond in Hinglish (Hindi + English). Use modern spoken style."

    # Build messages — keep last 8 turns for context
    messages = [{"role": "system", "content": sys_prompt}]
    for h in history[-8:]:
        if h.get("content") and h.get("role") in ("user", "assistant", "tool"):
            messages.append({"role": h["role"], "content": h["content"]})
    messages.append({"role": "user", "content": text})

    full_response = ""

    try:
        # First Pass: Check for tool calls (Non-streaming for reliability)
        response = await groq_client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=messages,
            tools=JARVIS_TOOLS,
            tool_choice="auto",
            max_tokens=250,
            temperature=0.75,
        )

        response_message = response.choices[0].message
        
        # Check for leaked tool calls in the content string if no native tool calls
        import re
        content = response_message.content or ""
        extracted_tool_calls = list(response_message.tool_calls) if response_message.tool_calls else []
        
        if not extracted_tool_calls and "<function=" in content:
            match = re.search(r'<function=([^=]+)=({.*?})</function>', content)
            if match:
                extracted_func_name = match.group(1)
                extracted_args_str = match.group(2)
                
                class SimpleToolCall:
                    def __init__(self, id, name, arguments):
                        self.id = id
                        self.type = "function"
                        self.function = self.Function(name, arguments)
                    class Function:
                        def __init__(self, name, arguments):
                            self.name = name
                            self.arguments = arguments
                            
                extracted_tool_calls = [SimpleToolCall("call_mock_1", extracted_func_name, extracted_args_str)]
                # Remove the tag from spoken text
                response_message.content = re.sub(r'<function=.*?</function>', '', content).strip()

        # If the LLM decided to call a tool
        if extracted_tool_calls:
            # Construct the assistant message for the history
            assistant_msg = {
                "role": "assistant",
                "content": response_message.content,
                "tool_calls": [
                    {
                        "id": t.id,
                        "type": "function",
                        "function": {
                            "name": t.function.name,
                            "arguments": t.function.arguments,
                        }
                    } for t in extracted_tool_calls
                ]
            }
            messages.append(assistant_msg)
            
            # Execute all tools
            for tool_call in extracted_tool_calls:
                func_name = tool_call.function.name
                args_str = tool_call.function.arguments
                print(f"[TOOL] Executing {func_name} with args: {args_str}")
                
                try:
                    args = json.loads(args_str)
                except Exception:
                    args = {}
                    
                result = await execute_tool(func_name, args)
                print(f"[TOOL] Result: {result}")
                
                # Append tool result to messages
                messages.append({
                    "role": "tool",
                    "tool_call_id": tool_call.id,
                    "content": result,
                })

            # Second Pass: Get final response from LLM (streaming)
            stream = await groq_client.chat.completions.create(
                model="llama-3.3-70b-versatile",
                messages=messages,
                stream=True,
                max_tokens=250,
                temperature=0.75,
            )
            
            async for chunk in stream:
                delta = chunk.choices[0].delta.content
                if not delta:
                    continue
                full_response += delta
                await websocket.send_text(json.dumps({
                    "type": "token",
                    "content": delta,
                }))
                
        else:
            # No tool was called, we just use the response content.
            # Artificially stream it for the frontend typing effect
            full_response = response_message.content or ""
            words = full_response.split(" ")
            for i, word in enumerate(words):
                content_to_send = word + (" " if i < len(words) - 1 else "")
                await websocket.send_text(json.dumps({
                    "type": "token",
                    "content": content_to_send,
                }))
                await asyncio.sleep(0.02) # Simulate typing delay

        # ── Synthesize complete audio at once ──────────────────────
        # This completely removes any "messy" pauses between sentences
        if full_response.strip():
            print(f"[TTS] Synthesizing full text: {full_response.strip()}")
            audio_bytes = await synthesize_text(full_response.strip(), lang)
            if audio_bytes:
                await websocket.send_text(json.dumps({
                    "type": "audio",
                    "data": base64.b64encode(audio_bytes).decode("utf-8"),
                }))

    except Exception as e:
        print(f"[ERROR] {e}")
        await websocket.send_text(json.dumps({"type": "error", "message": str(e)}))

    finally:
        # Signal frontend that response is complete
        await websocket.send_text(json.dumps({
            "type": "done",
            "full": full_response,
        }))
