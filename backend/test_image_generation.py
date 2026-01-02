#!/usr/bin/env python3
"""Test script for image generation using OpenAI Agents SDK.

This script tests image generation independently to verify the tool works correctly.
It follows the same pattern as Stage 4 and the OpenAI example.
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
    pass  # dotenv not available, rely on environment variables

from agents import Agent, ImageGenerationTool, Runner, trace
from openai.types.responses.tool_param import ImageGeneration


def _get_field(obj: Any, key: str) -> Any:
    """Helper to get field from dict or object."""
    if isinstance(obj, Mapping):
        return obj.get(key)
    return getattr(obj, key, None)


async def main() -> None:
    """Test image generation."""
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
    
    # Create agent with image generation tool (same config as Stage 4)
    print("\n🤖 Creating agent with ImageGenerationTool...")
    img_config = ImageGeneration(type="image_generation", quality="auto")
    
    agent = Agent(
        name="Image Generator Test",
        instructions="You are a helpful agent that generates images when requested.",
        tools=[
            ImageGenerationTool(tool_config=img_config)
        ],
    )
    
    # Test prompt
    prompt = "Create an image of a frog eating a pizza, comic book style."
    print(f"\n🎨 Generating image for prompt: {prompt!r}")
    print("   This may take a while...")
    
    try:
        with trace("Image generation test"):
            result = await Runner.run(agent, prompt)
            
        print(f"\n✅ Run completed!")
        print(f"   Final output: {result.final_output[:200] if result.final_output else 'None'}...")
        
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
                    filename = f"generated_image_{idx + 1}.png"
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
            print("   This might indicate:")
            print("   - The tool wasn't called")
            print("   - The result format is different than expected")
            print("   - There was an error during generation")
            
            # Debug: print all item types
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

