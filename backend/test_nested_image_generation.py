#!/usr/bin/env python3
"""Test script for nested agent image generation (mimics Stage 4 setup).

This script tests the Manager -> Graphic Artist -> Image Generation flow
to verify that image generation results from nested agents are properly
detected and processed.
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


async def process_image_generation_output(raw_item: Any, output_dir: Path, agent_name: str) -> bool:
    """Process image generation output (mimics _process_image_generation_output)."""
    try:
        print(f"  Processing image generation output for agent: {agent_name}")
        
        if isinstance(raw_item, dict):
            img_result = raw_item.get("result")
        else:
            img_result = getattr(raw_item, "result", None)
        
        if not img_result or not isinstance(img_result, str):
            print(f"  ⚠️ No valid image result found. Type: {type(img_result)}, Value: {str(img_result)[:100] if img_result else 'None'}")
            return False
        
        print(f"  ✅ Found image result string, length: {len(img_result)} chars")
        
        try:
            image_bytes = base64.b64decode(img_result)
            print(f"  ✅ Decoded image ({len(image_bytes)} bytes)")
        except Exception as decode_err:
            print(f"  ❌ Failed to decode base64 image: {decode_err}")
            return False
        
        # Save to file
        import time
        timestamp = int(time.time() * 1000)
        filename = f"nested_test_image_{timestamp}.png"
        file_path = output_dir / filename
        file_path.write_bytes(image_bytes)
        
        print(f"  ✅ Image saved to: {file_path.resolve()}")
        return True
        
    except Exception as e:
        print(f"  ❌ Error processing image generation output: {e}")
        import traceback
        traceback.print_exc()
        return False


async def process_tool_output(raw_item: Any, output_dir: Path, agent_name: str) -> bool:
    """Process tool output (mimics _process_tool_output with enhanced detection)."""
    if raw_item is None:
        return False
    
    try:
        # Extract call_type - check dict first, then attributes
        call_type = None
        if isinstance(raw_item, dict):
            call_type = raw_item.get("type")
        else:
            call_type = getattr(raw_item, "type", None)
        
        print(f"  Processing tool output: type={call_type}, raw_type={type(raw_item).__name__}")
        
        # Check for image generation result by presence of "result" field with base64 data
        # This handles cases where type field might be missing or different
        img_result = None
        if isinstance(raw_item, dict):
            img_result = raw_item.get("result")
            # Also check if id starts with "ig_" (image generation ID pattern)
            item_id = raw_item.get("id", "")
            if not call_type and item_id and item_id.startswith("ig_"):
                call_type = "image_generation_call"
                print(f"  ✅ Detected image_generation_call by ID pattern: {item_id[:20]}...")
        else:
            img_result = getattr(raw_item, "result", None)
            item_id = getattr(raw_item, "id", None)
            if not call_type and item_id and str(item_id).startswith("ig_"):
                call_type = "image_generation_call"
                print(f"  ✅ Detected image_generation_call by ID pattern: {item_id[:20]}...")
        
        # If we found a result field that looks like base64 image data, process it
        if img_result and isinstance(img_result, str) and len(img_result) > 100:
            # Check if it looks like base64 (starts with common image base64 prefixes)
            if img_result.startswith("iVBORw0KGgo") or img_result.startswith("/9j/") or len(img_result) > 10000:
                print(f"  ✅ Found potential image generation result (length: {len(img_result)}), processing...")
                return await process_image_generation_output(raw_item, output_dir, agent_name)
        
        # Check by call_type
        if call_type == "image_generation_call":
            print(f"  ✅ Detected image_generation_call by type field")
            return await process_image_generation_output(raw_item, output_dir, agent_name)
        
        # Try to convert to dict and check again
        data = None
        if hasattr(raw_item, "model_dump"):
            data = raw_item.model_dump()
        elif hasattr(raw_item, "dict"):
            data = raw_item.dict()
        elif isinstance(raw_item, dict):
            data = raw_item
        else:
            # Try to convert to dict by accessing common attributes
            data = {}
            for attr in ["type", "id", "result", "container_id", "container", "output", "annotations"]:
                if hasattr(raw_item, attr):
                    data[attr] = getattr(raw_item, attr)
        
        if data and isinstance(data, dict):
            print(f"  Tool output data keys: {list(data.keys())}")
            if data.get("type") == "image_generation_call":
                print(f"  ✅ Detected image_generation_call in data dict")
                return await process_image_generation_output(data, output_dir, agent_name)
            
            # Check for result field in data
            if "result" in data and isinstance(data["result"], str) and len(data["result"]) > 100:
                if data["result"].startswith("iVBORw0KGgo") or data["result"].startswith("/9j/"):
                    print(f"  ✅ Found image result in data dict")
                    return await process_image_generation_output(data, output_dir, agent_name)
        
        return False
        
    except Exception as e:
        print(f"  ❌ Error in process_tool_output: {e}")
        import traceback
        traceback.print_exc()
        return False


async def main() -> None:
    """Test nested agent image generation."""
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
    
    print(f"\n🎨 Setting up nested agent structure:")
    print(f"   1. Manager agent (orchestrator)")
    print(f"   2. Graphic Artist agent (specialist with image generation tool)")
    print(f"   3. Image Generation tool")
    
    # Create Graphic Artist agent with image generation tool
    img_config = ImageGeneration(type="image_generation", quality="auto")
    graphic_artist_agent = Agent(
        name=graphic_artist_def.display_name,
        instructions=graphic_artist_def.instructions,
        tools=[ImageGenerationTool(tool_config=img_config)],
    )
    
    print(f"\n✅ Created Graphic Artist agent with ImageGenerationTool")
    
    # Track image generation results from nested agent streaming
    nested_image_results = []
    
    # Track pending image generation calls - wait for their results
    pending_image_calls = {}  # id -> ImageGenerationCall object
    
    # Create stream handler for nested agent (mimics Stage 4 implementation)
    async def handle_nested_stream(event: Any) -> None:
        """Handle streaming events from nested Graphic Artist agent."""
        try:
            print(f"      [NESTED STREAM] Event received: {type(event).__name__}")
            
            # Extract event type - try multiple patterns (matching Stage 4)
            stream_event = None
            if hasattr(event, "event"):
                stream_event = event.event
            elif isinstance(event, dict):
                stream_event = event.get("event")
            elif hasattr(event, "type"):
                stream_event = event
            
            if not stream_event:
                return
            
            event_type = None
            if hasattr(stream_event, "type"):
                event_type = stream_event.type
            elif isinstance(stream_event, dict):
                event_type = stream_event.get("type")
            
            print(f"      [NESTED STREAM] Event type: {event_type}")
            
            # Check for run completion - the nested agent's result might be available here
            if event_type == "run_completed_stream_event" or "completed" in str(event_type).lower():
                print(f"      [NESTED STREAM] ✅ Nested agent run completed!")
                # Try to get the result object
                result_obj = None
                if hasattr(stream_event, "result"):
                    result_obj = stream_event.result
                elif hasattr(stream_event, "data"):
                    result_obj = stream_event.data
                elif isinstance(stream_event, dict):
                    result_obj = stream_event.get("result") or stream_event.get("data")
                
                if result_obj and hasattr(result_obj, "new_items"):
                    print(f"      [NESTED STREAM] Found result with new_items!")
                    nested_new_items = result_obj.new_items
                    if callable(nested_new_items):
                        nested_new_items = nested_new_items()
                    
                    print(f"      [NESTED STREAM] Processing {len(nested_new_items) if nested_new_items else 0} new_items from completed run...")
                    for nested_item in (nested_new_items or []):
                        nested_item_type = getattr(nested_item, "type", None)
                        if nested_item_type == "tool_call_item":
                            nested_raw_item = getattr(nested_item, "raw_item", None)
                            if nested_raw_item:
                                if await process_tool_output(nested_raw_item, out_dir, "Graphic Artist"):
                                    nested_image_results.append(nested_raw_item)
                                    print(f"      [NESTED STREAM] ✅✅ Image generation result from completed run!")
            
            # Handle run_item_stream_event (like Stage 4 does)
            if event_type == "run_item_stream_event":
                item = None
                if hasattr(stream_event, "item"):
                    item = stream_event.item
                elif isinstance(stream_event, dict):
                    item = stream_event.get("item")
                
                if item:
                    item_type = None
                    event_name = None
                    if hasattr(item, "type"):
                        item_type = item.type
                    elif isinstance(item, dict):
                        item_type = item.get("type")
                    
                    if hasattr(stream_event, "name"):
                        event_name = stream_event.name
                    elif isinstance(stream_event, dict):
                        event_name = stream_event.get("name")
                    
                    print(f"      [NESTED STREAM] Item type: {item_type}, Event name: {event_name}")
                    
                    # Check for tool_call_item to see what tool is being called
                    if item_type == "tool_call_item":
                        raw = None
                        if hasattr(item, "raw_item"):
                            raw = item.raw_item
                        elif isinstance(item, dict):
                            raw = item.get("raw_item")
                        
                        if raw:
                            # Check if this is image generation
                            call_type = None
                            if isinstance(raw, dict):
                                call_type = raw.get("type")
                            elif hasattr(raw, "type"):
                                call_type = getattr(raw, "type", None)
                            
                            if call_type == "image_generation_call":
                                print(f"      [NESTED STREAM] ✅ Found image_generation_call!")
                            else:
                                print(f"      [NESTED STREAM] Tool call type: {call_type}")
                    
                    # Check for tool_output events
                    if event_name == "tool_output" or item_type == "tool_call_output_item":
                        raw = None
                        if hasattr(item, "raw_item"):
                            raw = item.raw_item
                        elif isinstance(item, dict):
                            raw = item.get("raw_item")
                        
                        if raw:
                            print(f"      [NESTED STREAM] ✅ Received tool_output from Graphic Artist")
                            # Process the tool output
                            if await process_tool_output(raw, out_dir, "Graphic Artist"):
                                nested_image_results.append(raw)
                                print(f"      [NESTED STREAM] ✅✅ Image generation result processed!")
                    
                    # Also check if item itself is an image generation result (not just the raw_item)
                    if item_type == "tool_call_item":
                        # Check the item directly for image generation data
                        if await process_tool_output(item, out_dir, "Graphic Artist"):
                            nested_image_results.append(item)
                            print(f"      [NESTED STREAM] ✅✅ Image generation result from item itself!")
            
            # Also check raw_response_event for tool outputs (like Stage 4 does)
            elif event_type == "raw_response_event":
                data = None
                if hasattr(stream_event, "data"):
                    data = stream_event.data
                elif isinstance(stream_event, dict):
                    data = stream_event.get("data")
                
                if data:
                    data_type_name = type(data).__name__
                    
                    # Check if this is a ResponseImageGenerationCall with a result
                    if "ImageGeneration" in data_type_name:
                        # Check if it has a result now
                        result_val = None
                        if hasattr(data, "result"):
                            result_val = getattr(data, "result", None)
                        elif hasattr(data, "model_dump"):
                            try:
                                data_dict = data.model_dump()
                                result_val = data_dict.get("result")
                            except:
                                pass
                        
                        if result_val and isinstance(result_val, str) and len(result_val) > 100:
                            call_id = getattr(data, "id", None) or (data.model_dump().get("id") if hasattr(data, "model_dump") else None)
                            print(f"      [NESTED STREAM] ✅ Found ImageGenerationCall with result! id={call_id}, length={len(result_val)}")
                            result_obj = {"type": "image_generation_call", "result": result_val, "id": call_id}
                            if await process_tool_output(result_obj, out_dir, "Graphic Artist"):
                                nested_image_results.append(result_obj)
                                print(f"      [NESTED STREAM] ✅✅ Image generation result processed!")
                                # Remove from pending if tracked
                                if call_id and call_id in pending_image_calls:
                                    del pending_image_calls[call_id]
                        elif call_id := (getattr(data, "id", None) or (data.model_dump().get("id") if hasattr(data, "model_dump") else None)):
                            # Track this call if result not ready yet
                            if call_id not in pending_image_calls:
                                pending_image_calls[call_id] = data
                                print(f"      [NESTED STREAM] Tracking ImageGenerationCall: {call_id}")
                    
                    # Check for ResponseOutputItemDoneEvent - this contains the final result!
                    if "OutputItemDone" in data_type_name or "output_item.done" in str(data_type_name).lower():
                        item = None
                        if hasattr(data, "item"):
                            item = data.item
                        elif isinstance(data, dict):
                            item = data.get("item")
                        
                        if item:
                            item_type_name = type(item).__name__
                            print(f"      [NESTED STREAM] OutputItemDone item type: {item_type_name}")
                            
                            # Check if this is ImageGenerationCall with result
                            if "ImageGeneration" in item_type_name:
                                result_val = None
                                if hasattr(item, "result"):
                                    result_val = getattr(item, "result", None)
                                elif hasattr(item, "model_dump"):
                                    try:
                                        item_dict = item.model_dump()
                                        result_val = item_dict.get("result")
                                    except:
                                        pass
                                
                                if result_val and isinstance(result_val, str) and len(result_val) > 100:
                                    call_id = getattr(item, "id", None) or (item.model_dump().get("id") if hasattr(item, "model_dump") else None)
                                    print(f"      [NESTED STREAM] ✅✅ Found result in OutputItemDone! id={call_id}, length={len(result_val)}")
                                    result_obj = {"type": "image_generation_call", "result": result_val, "id": call_id}
                                    if await process_tool_output(result_obj, out_dir, "Graphic Artist"):
                                        nested_image_results.append(result_obj)
                                        print(f"      [NESTED STREAM] ✅✅✅ Image generation result processed from OutputItemDone!")
                                        if call_id and call_id in pending_image_calls:
                                            del pending_image_calls[call_id]
                            
                            # Also try processing the item directly
                            if await process_tool_output(item, out_dir, "Graphic Artist"):
                                nested_image_results.append(item)
                                print(f"      [NESTED STREAM] ✅✅ Image generation result from OutputItemDone item!")
                    
                    # Check for ResponseOutputItemAddedEvent which might contain the final image generation result
                    if "OutputItemAdded" in data_type_name or "output_item" in str(data_type_name).lower():
                        item = None
                        if hasattr(data, "item"):
                            item = data.item
                        elif isinstance(data, dict):
                            item = data.get("item")
                        
                        if item:
                            item_type_name = type(item).__name__
                            print(f"      [NESTED STREAM] Output item type: {item_type_name}")
                            
                            # Special handling for ImageGenerationCall - inspect its structure
                            if "ImageGeneration" in item_type_name or "ImageGen" in item_type_name:
                                print(f"      [NESTED STREAM] Inspecting {item_type_name} structure...")
                                
                                # Try to get all attributes
                                attrs = []
                                if hasattr(item, "__dict__"):
                                    attrs = list(vars(item).keys())
                                elif hasattr(item, "__annotations__"):
                                    attrs = list(item.__annotations__.keys())
                                
                                print(f"      [NESTED STREAM] Available attributes: {attrs[:10]}")
                                
                                # Try model_dump to see all fields
                                try:
                                    if hasattr(item, "model_dump"):
                                        item_dict = item.model_dump()
                                        print(f"      [NESTED STREAM] model_dump keys: {list(item_dict.keys())[:10]}")
                                        
                                        # Look for result, image, data, or base64 fields
                                        result_val = (item_dict.get("result") or 
                                                     item_dict.get("image") or 
                                                     item_dict.get("data") or
                                                     item_dict.get("base64") or
                                                     item_dict.get("image_data"))
                                        
                                        print(f"      [NESTED STREAM] result_val type: {type(result_val).__name__}, length: {len(str(result_val)) if result_val else 0}")
                                        
                                        # Get the ID to track this call
                                        call_id = item_dict.get("id") or getattr(item, "id", None)
                                        
                                        if result_val:
                                            if isinstance(result_val, str) and len(result_val) > 100:
                                                print(f"      [NESTED STREAM] ✅ Found result in model_dump (length: {len(result_val)})")
                                                result_obj = {"type": "image_generation_call", "result": result_val, "id": call_id}
                                                if await process_tool_output(result_obj, out_dir, "Graphic Artist"):
                                                    nested_image_results.append(result_obj)
                                                    print(f"      [NESTED STREAM] ✅✅ Image generation result processed!")
                                                # Remove from pending if it was there
                                                if call_id and call_id in pending_image_calls:
                                                    del pending_image_calls[call_id]
                                            else:
                                                print(f"      [NESTED STREAM] Result found but invalid: type={type(result_val)}, len={len(str(result_val)) if result_val else 0}")
                                        else:
                                            print(f"      [NESTED STREAM] No result yet - tracking call_id: {call_id}")
                                            # Store for later processing when result arrives
                                            if call_id:
                                                pending_image_calls[call_id] = item
                                except Exception as e:
                                    print(f"      [NESTED STREAM] Error in model_dump: {e}")
                                    import traceback
                                    traceback.print_exc()
                                
                                # Try direct attribute access
                                for attr_name in ["result", "image", "data", "base64", "image_data", "output"]:
                                    if hasattr(item, attr_name):
                                        attr_val = getattr(item, attr_name)
                                        if attr_val and isinstance(attr_val, str) and len(attr_val) > 100:
                                            print(f"      [NESTED STREAM] ✅ Found {attr_name} attribute (length: {len(attr_val)})")
                                            result_obj = {"type": "image_generation_call", "result": attr_val}
                                            if await process_tool_output(result_obj, out_dir, "Graphic Artist"):
                                                nested_image_results.append(result_obj)
                                                print(f"      [NESTED STREAM] ✅✅ Image generation result processed!")
                                                break
                            
                            # Check if item has a result field (for image generation)
                            if hasattr(item, "result"):
                                result_val = getattr(item, "result", None)
                                if result_val and isinstance(result_val, str) and len(result_val) > 100:
                                    print(f"      [NESTED STREAM] ✅ Found result field in item (length: {len(result_val)})")
                                    if await process_tool_output(item, out_dir, "Graphic Artist"):
                                        nested_image_results.append(item)
                                        print(f"      [NESTED STREAM] ✅✅ Image generation result processed!")
                            
                            # Also check if this item is an image generation result
                            if await process_tool_output(item, out_dir, "Graphic Artist"):
                                nested_image_results.append(item)
                                print(f"      [NESTED STREAM] ✅✅ Image generation result from output item!")
                    
                    # Check if data itself has a result field (for ResponseImageGenerationCall)
                    if hasattr(data, "result"):
                        result_val = getattr(data, "result", None)
                        if result_val and isinstance(result_val, str) and len(result_val) > 100:
                            print(f"      [NESTED STREAM] ✅ Found result field in data (length: {len(result_val)})")
                            if await process_tool_output(data, out_dir, "Graphic Artist"):
                                nested_image_results.append(data)
                                print(f"      [NESTED STREAM] ✅✅ Image generation result processed!")
                    
                    # Also check the data itself
                    if await process_tool_output(data, out_dir, "Graphic Artist"):
                        nested_image_results.append(data)
                        print(f"      [NESTED STREAM] ✅✅ Image generation result from raw_response_event!")
        except Exception as e:
            print(f"      [NESTED STREAM] Error: {e}")
            import traceback
            traceback.print_exc()
    
    # Convert Graphic Artist to a tool for Manager with streaming callback
    graphic_artist_tool = graphic_artist_agent.as_tool(
        tool_name="delegate_to_graphic_artist",
        tool_description=graphic_artist_def.tool_description or "Delegate illustration tasks to Graphic Artist",
        on_stream=handle_nested_stream,  # Enable streaming for nested agent
    )
    
    print(f"✅ Created Graphic Artist as tool with streaming: delegate_to_graphic_artist")
    
    # Create Manager agent with Graphic Artist tool
    manager_agent = Agent(
        name="Manager",
        instructions="""You are a Manager coordinating a team of specialists.

When you need an image created, delegate to the Graphic Artist using the delegate_to_graphic_artist tool.

Always provide clear, specific instructions to specialists.""",
        tools=[graphic_artist_tool],
    )
    
    print(f"✅ Created Manager agent with Graphic Artist tool")
    
    # Test prompt
    prompt = "Create a minimalist image: a red apple on a white background, simple and clean."
    print(f"\n🎨 Testing nested agent flow:")
    print(f"   Manager receives: {prompt!r}")
    print(f"   Manager delegates to Graphic Artist")
    print(f"   Graphic Artist calls image generation tool")
    print(f"   This may take a while...")
    
    try:
        print(f"\n🔄 Using streaming to capture nested agent events...")
        with trace("Nested agent image generation test"):
            # Use run_streamed to get streaming events (like Stage 4 does)
            result_stream = Runner.run_streamed(
                manager_agent,
                input=prompt,
            )
            
            # Process stream events
            accumulated_output = []
            async for event in result_stream.stream_events():
                event_type = getattr(event, "type", None)
                # The nested stream handler should catch nested agent events
                # But we can also check here for debugging
                if event_type:
                    if "tool" in str(event_type).lower() or "output" in str(event_type).lower() or "item" in str(event_type).lower():
                        print(f"   [MAIN STREAM] Event: {event_type}")
                    
                    # Collect text output
                    if hasattr(event, "delta") and event.delta:
                        accumulated_output.append(event.delta)
            
            # After streaming completes, the nested stream handler should have captured results
            print(f"\n🔍 After streaming, nested stream handler captured {len(nested_image_results)} image(s)")
            
            # Check pending image calls one more time
            print(f"\n🔍 Checking {len(pending_image_calls)} pending image generation calls after stream completes...")
            for call_id, pending_item in list(pending_image_calls.items()):
                print(f"   Checking pending call: {call_id}")
                # Try to get the result again - it might be populated now
                try:
                    if hasattr(pending_item, "model_dump"):
                        item_dict = pending_item.model_dump()
                        result_val = item_dict.get("result")
                        if result_val and isinstance(result_val, str) and len(result_val) > 100:
                            print(f"   ✅ Found result for {call_id} (length: {len(result_val)})")
                            result_obj = {"type": "image_generation_call", "result": result_val, "id": call_id}
                            if await process_tool_output(result_obj, out_dir, "Graphic Artist"):
                                nested_image_results.append(result_obj)
                                print(f"   ✅✅ Processed pending image generation result!")
                                del pending_image_calls[call_id]
                        else:
                            print(f"   Result still None for {call_id}")
                except Exception as e:
                    print(f"   Error checking pending call: {e}")
                    import traceback
                    traceback.print_exc()
            
            # After streaming completes, try to access result.new_items
            # The result_stream should have a way to get the final result
            result = None
            if hasattr(result_stream, "result"):
                result = result_stream.result
            elif hasattr(result_stream, "get_result"):
                result = await result_stream.get_result()
            else:
                # Try to access new_items directly
                if hasattr(result_stream, "new_items"):
                    result = result_stream
            
        print(f"\n✅ Run completed!")
        print(f"   Final output: {''.join(accumulated_output)[:300] if accumulated_output else 'None'}...")
        
        # Process Manager's new_items (should contain Graphic Artist tool call)
        print(f"\n🔍 Step 1: Checking Manager's result.new_items ({len(result.new_items) if result.new_items else 0} items)...")
        
        found_images = 0
        nested_results_processed = 0
        
        for idx, item in enumerate(result.new_items or []):
            item_type = getattr(item, "type", None)
            print(f"   Manager Item {idx}: type={item_type}")
            
            raw_item = getattr(item, "raw_item", None)
            if not raw_item:
                continue
            
            # Check if this is a tool_call_output_item (contains nested agent's output)
            if item_type == "tool_call_output_item":
                print(f"      ✅ Found tool_call_output_item - checking for nested agent output...")
                
                # Extract output from tool_call_output_item
                output = None
                if isinstance(raw_item, dict):
                    output = raw_item.get("output")
                    call_id = raw_item.get("call_id")
                    print(f"      call_id: {call_id}, output type: {type(output).__name__}")
                else:
                    output = getattr(raw_item, "output", None)
                    call_id = getattr(raw_item, "call_id", None)
                    print(f"      call_id: {call_id}, output type: {type(output).__name__}")
                
                # The output is typically a string (text response from nested agent)
                # But we need to access the nested agent's result object which has new_items
                # The nested agent's result might be accessible through the Runner or we need to
                # track it during streaming
                
                # For now, let's check if we can find the nested agent's result by matching call_id
                # with the tool_call_item we saw earlier
                print(f"      Output is a string (text response), not the result object")
                print(f"      Note: Nested agent's tool outputs should be captured via streaming")
            
            # Check if this is the Graphic Artist tool call
            tool_name = None
            if isinstance(raw_item, dict):
                tool_name = raw_item.get("name") or raw_item.get("type")
            else:
                tool_name = getattr(raw_item, "name", None) or getattr(raw_item, "type", None)
            
            if tool_name:
                print(f"      Tool name: {tool_name}")
                
                # If this is the Graphic Artist tool result, try to access nested result
                if "graphic_artist" in str(tool_name).lower():
                    print(f"      ✅ Found Graphic Artist tool call")
                    
                    # Try to access the nested agent's result
                    nested_result = None
                    if isinstance(raw_item, dict):
                        nested_result = raw_item.get("result")
                    else:
                        nested_result = getattr(raw_item, "result", None)
                    
                    if nested_result:
                        print(f"      Found nested result object: {type(nested_result).__name__}")
                        
                        # Check if nested_result has new_items
                        if hasattr(nested_result, "new_items"):
                            nested_new_items = nested_result.new_items
                            if callable(nested_new_items):
                                nested_new_items = nested_new_items()
                            
                            print(f"      ✅ Found nested agent's new_items ({len(nested_new_items) if nested_new_items else 0} items)")
                            
                            # Process nested agent's new_items for image generation
                            for nested_idx, nested_item in enumerate(nested_new_items or []):
                                nested_item_type = getattr(nested_item, "type", None)
                                print(f"         Nested Item {nested_idx}: type={nested_item_type}")
                                
                                if nested_item_type == "tool_call_item":
                                    nested_raw_item = getattr(nested_item, "raw_item", None)
                                    if nested_raw_item:
                                        print(f"         Processing nested tool_call_item...")
                                        if await process_tool_output(nested_raw_item, out_dir, "Graphic Artist"):
                                            found_images += 1
                                            nested_results_processed += 1
                    
                    # Also try processing the raw_item directly (in case result is embedded)
                    print(f"      Also checking raw_item directly for image generation...")
                    if await process_tool_output(raw_item, out_dir, "Graphic Artist"):
                        found_images += 1
            
            # Also check if this item itself is an image generation call
            if item_type == "tool_call_item":
                raw_item = getattr(item, "raw_item", None)
                if raw_item:
                    if await process_tool_output(raw_item, out_dir, "Manager"):
                        found_images += 1
        
        # Also check Manager's new_items directly for image generation (fallback)
        print(f"\n🔍 Step 2: Checking Manager's new_items directly for image_generation_call...")
        for idx, item in enumerate(result.new_items or []):
            item_type = getattr(item, "type", None)
            if item_type == "tool_call_item":
                raw_item = getattr(item, "raw_item", None)
                if raw_item:
                    call_type = None
                    if isinstance(raw_item, dict):
                        call_type = raw_item.get("type")
                    elif hasattr(raw_item, "type"):
                        call_type = getattr(raw_item, "type", None)
                    
                    if call_type == "image_generation_call":
                        print(f"   ✅ Found image_generation_call in Manager's new_items")
                        if await process_tool_output(raw_item, out_dir, "Manager"):
                            found_images += 1
        
        # Check if we found images via streaming
        if nested_image_results:
            print(f"\n✅ Found {len(nested_image_results)} image(s) via nested agent streaming!")
            found_images += len(nested_image_results)
        
        if found_images == 0:
            print("\n❌ No image generation results found")
            print("   This indicates the nested agent results aren't being processed correctly.")
            print(f"   Nested stream results: {len(nested_image_results)}")
            print("\n   Debug: All Manager new_items:")
            for idx, item in enumerate(result.new_items or []):
                item_type = getattr(item, "type", None)
                print(f"      Item {idx}: {item_type} ({type(item).__name__})")
                if hasattr(item, "raw_item"):
                    raw = item.raw_item
                    if isinstance(raw, dict):
                        print(f"         raw_item keys: {list(raw.keys())[:10]}")
                        if "result" in raw:
                            result_val = raw["result"]
                            print(f"         result type: {type(result_val).__name__}, length: {len(str(result_val)) if isinstance(result_val, str) else 'N/A'}")
                    elif hasattr(raw, "__dict__"):
                        print(f"         raw_item attrs: {list(vars(raw).keys())[:10]}")
            
            sys.exit(1)
        else:
            print(f"\n✅ Success! Found and processed {found_images} image(s)")
            print(f"   Nested results processed: {nested_results_processed}")
            print(f"   Check the output directory: {out_dir.resolve()}")
            
    except Exception as e:
        print(f"\n❌ Error during nested agent image generation: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())

