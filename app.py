import os
import json
from flask import Flask, request, jsonify, render_template, send_from_directory
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

app = Flask(__name__)

# Route to serve the main frontend dashboard
@app.route('/')
def index():
    return render_template('index.html')

# Endpoint to check backend API key configuration status
@app.route('/api/config', methods=['GET'])
def get_config():
    server_key_configured = bool(os.environ.get("GEMINI_API_KEY"))
    return jsonify({
        "serverKeyConfigured": server_key_configured,
        "defaultModel": "gemini-3.5-flash"
    })

# Endpoint to handle the chat message and history payload
@app.route('/api/chat', methods=['POST'])
def chat():
    try:
        data = request.json or {}
        history = data.get("history", [])
        client_key = data.get("apiKey", "").strip()
        model_name = data.get("model", "gemini-3.5-flash")
        temperature = float(data.get("temperature", 0.7))
        system_instruction = data.get("systemInstruction", "").strip()

        # Determine which API key to use
        api_key = client_key if client_key else os.environ.get("GEMINI_API_KEY")
        if not api_key:
            return jsonify({
                "error": "No Gemini API key provided. Please configure it in .env or enter it in the configuration sidebar."
            }), 400

        # Import SDK inside the route to handle dynamically configured keys safely
        import google.generativeai as genai
        from google.generativeai.types import GenerationConfig
        
        # Configure the SDK with the chosen API key
        genai.configure(api_key=api_key)
        
        # Create GenerativeModel
        model_kwargs = {
            "model_name": model_name
        }
        if system_instruction:
            model_kwargs["system_instruction"] = system_instruction
            
        model = genai.GenerativeModel(**model_kwargs)
        
        # Build generation config
        generation_config = GenerationConfig(
            temperature=temperature
        )

        # Call Gemini API with the entire conversation history list (preserving memory payload)
        # Gemini Python SDK generate_content accepts standard dictionaries matching content schemas:
        # e.g. [{'role': 'user', 'parts': ['hello']}, {'role': 'model', 'parts': ['hi']}]
        response = model.generate_content(
            contents=history,
            generation_config=generation_config
        )
        
        # Return response text
        return jsonify({
            "response": response.text
        })

    except Exception as e:
        print(f"API Error during chat execution: {e}")
        return jsonify({
            "error": str(e)
        }), 500

if __name__ == '__main__':
    # Run locally on port 5000
    app.run(host='127.0.0.1', port=5000, debug=True)
