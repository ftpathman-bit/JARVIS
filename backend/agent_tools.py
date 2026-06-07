import os
import asyncio
import time
import webbrowser
import pyautogui

JARVIS_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "open_website",
            "description": "Opens a website like YouTube, Instagram, Facebook in the default browser.",
            "parameters": {
                "type": "object",
                "properties": {
                    "url": {"type": "string", "description": "The full URL to open, e.g., 'https://www.youtube.com'"},
                },
                "required": ["url"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "open_application",
            "description": "Opens an application installed on the local Windows system, e.g., 'CapCut', 'Notepad', 'Calculator'.",
            "parameters": {
                "type": "object",
                "properties": {
                    "app_name": {"type": "string", "description": "The name of the application to open."},
                },
                "required": ["app_name"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "close_browser_tabs",
            "description": "Closes a specified number of currently active browser tabs.",
            "parameters": {
                "type": "object",
                "properties": {
                    "count": {"type": "integer", "description": "The number of tabs to close."},
                },
                "required": ["count"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "count_desktop_folders",
            "description": "Counts the number of folders present on the user's desktop.",
            "parameters": {
                "type": "object",
                "properties": {},
            },
        },
    }
]

async def execute_tool(func_name: str, args: dict) -> str:
    """Routes the tool call to the corresponding local python function."""
    try:
        if func_name == "open_website":
            url = args.get("url")
            if not url.startswith("http"):
                url = "https://" + url
            webbrowser.open(url)
            return f"Successfully opened {url}"

        elif func_name == "open_application":
            app_name = args.get("app_name")
            # Mimic user pressing Windows key, typing app name, and pressing Enter
            pyautogui.press('win')
            await asyncio.sleep(0.5)
            pyautogui.write(app_name, interval=0.05)
            await asyncio.sleep(1.0)
            pyautogui.press('enter')
            return f"Successfully attempted to open application: {app_name}"

        elif func_name == "close_browser_tabs":
            count = args.get("count", 1)
            for _ in range(count):
                pyautogui.hotkey('ctrl', 'w')
                await asyncio.sleep(0.2)
            return f"Successfully closed {count} tab(s)."

        elif func_name == "count_desktop_folders":
            desktop_path = os.path.join(os.environ.get('USERPROFILE', ''), 'Desktop')
            if not os.path.exists(desktop_path):
                return "Could not locate Desktop path."
            folders = [f for f in os.listdir(desktop_path) if os.path.isdir(os.path.join(desktop_path, f))]
            return f"There are {len(folders)} folders on your Desktop."

        else:
            return f"Tool {func_name} is not recognized."
    except Exception as e:
        return f"Error executing {func_name}: {str(e)}"
