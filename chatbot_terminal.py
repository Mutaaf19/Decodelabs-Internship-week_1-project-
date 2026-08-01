import os
import sys
import json
import time
from dotenv import load_dotenv

# Load env variables from .env if present
load_dotenv()

def get_api_key():
    # Try getting from environment
    api_key = os.environ.get("GEMINI_API_KEY")
    if api_key:
        return api_key
    
    print("\n" + "="*60)
    print("                  GEMINI API KEY REQUIRED")
    print("="*60)
    print("No GEMINI_API_KEY environment variable or .env file found.")
    print("Please get a free key from: https://aistudio.google.com/")
    print("-"*60)
    try:
        user_key = input("Enter your Gemini API Key: ").strip()
        if not user_key:
            print("API Key cannot be empty. Exiting.")
            sys.exit(1)
        return user_key
    except (KeyboardInterrupt, EOFError):
        print("\nExiting.")
        sys.exit(0)

# Load Gemini SDK
try:
    import google.generativeai as genai
    from google.generativeai.types import RequestOptions
except ImportError:
    print("Error: The 'google-generativeai' package is not installed.")
    print("Please wait for the installation to finish or run: pip install google-generativeai")
    sys.exit(1)

def print_help():
    print("\n" + "-"*40)
    print("Available Commands:")
    print("  /help     - Show this help message")
    print("  /history  - View the active in-memory payload (conversation history)")
    print("  /clear    - Clear conversation history (reset memory)")
    print("  /prune    - Set a max message limit to prune older history")
    print("  /status   - Show current session statistics")
    print("  /exit     - Exit the session")
    print("-"*40)

def main():
    api_key = get_api_key()
    genai.configure(api_key=api_key)
    
    # Configure parameters
    model_name = "gemini-3.5-flash"
    system_instruction = "You are a helpful, conversational, and precise AI assistant. You remember context from previous messages."
    
    print("\nInitializing Gemini Model...")
    try:
        model = genai.GenerativeModel(
            model_name=model_name,
            system_instruction=system_instruction
        )
    except Exception as e:
        print(f"Error initializing model: {e}")
        sys.exit(1)

    # In-memory history payload array
    # Format required by Gemini: list of dictionaries, each with 'role' ('user' or 'model') and 'parts' (list of strings)
    conversation_history = []
    
    # Session state
    max_history_messages = 20  # Default prune limit (10 turns = 20 messages)
    
    print("\n" + "="*60)
    print(f"    Custom AI Chatbot with Memory (Model: {model_name})")
    print("="*60)
    print("Type your message and press Enter.")
    print("Type /help to see special commands.")
    print("="*60 + "\n")
    
    while True:
        try:
            user_input = input("\nYou: ").strip()
        except (KeyboardInterrupt, EOFError):
            print("\nExiting. Goodbye!")
            break
            
        if not user_input:
            continue
            
        # Command Handling
        if user_input.startswith("/"):
            cmd = user_input.lower().split()[0]
            if cmd == "/exit":
                print("Goodbye!")
                break
            elif cmd == "/help":
                print_help()
                continue
            elif cmd == "/clear":
                conversation_history.clear()
                print("\n[System]: In-memory conversation history cleared successfully.")
                continue
            elif cmd == "/history":
                print("\n" + "="*60)
                print("          ACTIVE IN-MEMORY CONVERSATION PAYLOAD")
                print("="*60)
                if not conversation_history:
                    print("[] (History is empty)")
                else:
                    print(json.dumps(conversation_history, indent=2))
                print("="*60)
                continue
            elif cmd == "/status":
                print("\n" + "-"*40)
                print("Session Status:")
                print(f"  Active Model: {model_name}")
                print(f"  System Instruction: \"{system_instruction}\"")
                print(f"  Messages in Memory: {len(conversation_history)}")
                print(f"  Pruning Threshold: {max_history_messages} messages")
                print("-"*40)
                continue
            elif cmd == "/prune":
                try:
                    parts = user_input.split()
                    if len(parts) > 1:
                        limit = int(parts[1])
                    else:
                        limit_str = input("Enter new max message count limit (even number preferred, e.g. 10): ").strip()
                        limit = int(limit_str)
                    if limit < 2:
                        print("Pruning limit must be at least 2 messages.")
                    else:
                        max_history_messages = limit
                        print(f"\n[System]: Pruning limit updated to {max_history_messages} messages.")
                except ValueError:
                    print("Invalid number format.")
                continue
            else:
                print(f"Unknown command: {user_input}. Type /help for available commands.")
                continue

        # Append User input to in-memory list
        # Standard Gemini API format: role and parts
        conversation_history.append({
            "role": "user",
            "parts": [user_input]
        })
        
        # In-memory history pruning logic
        # Keep oldest system settings but slice message list if it exceeds threshold
        pruned_count = 0
        if len(conversation_history) > max_history_messages:
            # We want to keep the history within limit.
            # Slice from the start, but we should make sure we keep an even number of messages so it starts with a 'user' message.
            excess = len(conversation_history) - max_history_messages
            # Ensure we remove an even number of messages (whole user-model turns)
            if excess % 2 != 0:
                excess += 1
            
            pruned_count = excess
            conversation_history = conversation_history[excess:]
            print(f"\n[System Log]: History pruned. Removed {pruned_count} older messages to stay under memory limit.")

        print("AI: Thinking...", end="\r")
        sys.stdout.flush()
        
        start_time = time.time()
        try:
            # Send the entire updated conversation history payload to preserve context
            response = model.generate_content(conversation_history)
            
            # Print elapsed time and model response
            elapsed = time.time() - start_time
            # Clear thinking status line
            print(" " * 20, end="\r")
            print(f"AI ({elapsed:.1f}s): {response.text}")
            
            # Append model response to in-memory list to preserve context for the next turn
            conversation_history.append({
                "role": "model",
                "parts": [response.text]
            })
            
        except Exception as e:
            # Clear thinking status line
            print(" " * 20, end="\r")
            print(f"\n[Error API Call Failed]: {e}")
            # Remove the last user message so we don't save a broken interaction state
            if conversation_history and conversation_history[-1]["role"] == "user":
                conversation_history.pop()

if __name__ == "__main__":
    main()
