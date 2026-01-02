#!/usr/bin/env python3
"""Test script for Graphic Artist agent with image generation tool.

This script tests that the Graphic Artist agent can properly call the image generation tool.
"""

import asyncio
import base64
import os
import sys
from collections.abc import Mapping
from pathlib import Path
from typing import Any

# Add the app directory to the path so we can import
sys.path.insert(0, str(Path(__file__).parent))

# Load environment variables from .env file
try:
    from dotenv import load_dotenv
    env_path = Path(__file__).parent / ".env"
    if env_path.exists():
        load_dotenv(env_path)
except ImportError:
    pass

from agents import Agent, ImageGenerationTool, Runner, trace
from openai.types.responses.tool_param import ImageGeneration

# Import the Graphic Artist definition
from app.stages.stage4.team_pool import get_agent_by_id


def _get_field(obj: Any, key: str) -> Any:
    """Helper to get field from dict or object."""
    if isinstance(obj, Mapping):
        return obj.get(key)
    return getattr(obj, key, None)


async def main() -> None:
    """Test Graphic Artist agent."""
    # Check for API key
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        print("❌ ERROR: OPENAI_API_KEY environment variable not set")
        print("   Please set it before running this test.")
        sys.exit(1)
    
    # Create output directory
    out_dir = Path(__file__).parent / "test_image_outputs"
    out_dir.mkdir(parents=True, exist_ok=True)
    print(f"📁 Output directory: {out_dir.resolve()}")
    
    # Get Graphic Artist definition
    graphic_artist_def = get_agent_by_id("graphic_artist")
    if not graphic_artist_def:
        print("❌ ERROR: Graphic Artist definition not found")
        sys.exit(1)
    
    print(f"\n🎨 Graphic Artist Definition:")
    print(f"   ID: {graphic_artist_def.id}")
    print(f"   Display Name: {graphic_artist_def.display_name}")
    print(f"   Role: {graphic_artist_def.role}")
    print(f"   Tools: {[t.value for t in graphic_artist_def.tools]}")
    
    # Create tools for Graphic Artist
    tools = []
    for tool in graphic_artist_def.tools:
        if tool.value == "image_generation":
            img_config = ImageGeneration(type="image_generation", quality="auto")
            tools.append(ImageGenerationTool(tool_config=img_config))
            print(f"   ✅ Added ImageGenerationTool")
    
    if not tools:
        print("   ❌ ERROR: No image generation tool found!")
        sys.exit(1)
    
    # Create agent with Graphic Artist instructions and tools
    print(f"\n🤖 Creating Graphic Artist agent...")
    agent = Agent(
        name=graphic_artist_def.display_name,
        instructions=graphic_artist_def.instructions,
        tools=tools,
    )
    
    # Test prompt
    prompt = "Create a simple test image: a red apple on a white background, minimalist style."
    print(f"\n🎨 Testing with prompt: {prompt!r}")
    print("   This may take a while...")
    
    try:
        with trace("Graphic Artist test"):
            result = await Runner.run(agent, prompt)
            
        print(f"\n✅ Run completed!")
        print(f"   Final output: {result.final_output[:300] if result.final_output else 'None'}...")
        
        # Process new_items to find image generation results
        print(f"\n🔍 Checking {len(result.new_items) if result.new_items else 0} new_items for image results...")
        
        found_count = 0
        for idx, item in enumerate(result.new_items or []):
            item_type = getattr(item, "type", None)
            print(f"   Item {idx}: type={item_type}")
            
            # Match OpenAI example: only process tool_call_item types
            if item_type != "tool_call_item":
                continue
            
            # Get raw_item (raw_call in example)
            raw_item = getattr(item, "raw_item", None)
            if not raw_item:
                print(f"      ⚠️ No raw_item found")
                continue
            
            # Check if this is an image_generation_call
            call_type = None
            if isinstance(raw_item, dict):
                call_type = raw_item.get("type")
            elif hasattr(raw_item, "type"):
                call_type = getattr(raw_item, "type", None)
            
            print(f"      call_type={call_type}")
            
            if call_type == "image_generation_call":
                # Extract result (base64-encoded image)
                img_result = _get_field(raw_item, "result")
                
                if not isinstance(img_result, str):
                    print(f"      ⚠️ Result is not a string: {type(img_result)}")
                    continue
                
                if not img_result:
                    print(f"      ⚠️ Result is empty")
                    continue
                
                print(f"      ✅ Found image result (length: {len(img_result)} chars)")
                
                try:
                    # Decode base64 image
                    image_bytes = base64.b64decode(img_result)
                    print(f"      ✅ Decoded image ({len(image_bytes)} bytes)")
                    
                    # Save to file
                    filename = f"graphic_artist_test_{idx + 1}.png"
                    file_path = out_dir / filename
                    file_path.write_bytes(image_bytes)
                    
                    print(f"      ✅ Image saved to: {file_path.resolve()}")
                    found_count += 1
                    
                except Exception as decode_err:
                    print(f"      ❌ Failed to decode base64 image: {decode_err}")
                    import traceback
                    traceback.print_exc()
        
        if found_count == 0:
            print("\n❌ No image generation results found in new_items")
            print("   This indicates the agent did not call the image generation tool.")
            print("\n   Debug: All item types found:")
            for idx, item in enumerate(result.new_items or []):
                item_type = getattr(item, "type", None)
                print(f"      Item {idx}: {item_type} ({type(item).__name__})")
                if hasattr(item, "raw_item"):
                    raw = item.raw_item
                    if isinstance(raw, dict):
                        print(f"         raw_item keys: {list(raw.keys())}")
                    elif hasattr(raw, "__dict__"):
                        print(f"         raw_item attrs: {list(vars(raw).keys())[:10]}")
            
            sys.exit(1)
        else:
            print(f"\n✅ Success! Found and saved {found_count} image(s)")
            print(f"   Check the output directory: {out_dir.resolve()}")
            
    except Exception as e:
        print(f"\n❌ Error during image generation: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())

