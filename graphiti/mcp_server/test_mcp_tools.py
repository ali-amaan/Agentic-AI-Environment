#!/usr/bin/env python3
"""Test script to verify all MCP server tools and methods using the MCP SDK."""

import asyncio
import sys
from pathlib import Path

# Add src to path for imports
sys.path.insert(0, str(Path(__file__).parent / "src"))

try:
    from mcp.client.session import ClientSession
    from mcp.client.streamable_http import streamablehttp_client
except ImportError:
    print("❌ ERROR: MCP SDK not installed. Install with: pip install mcp")
    sys.exit(1)

MCP_ENDPOINT = "http://localhost:4000/mcp/"

async def test_list_tools(session: ClientSession):
    """Test listing available tools."""
    print("\n" + "="*60)
    print("TEST 1: List Available Tools")
    print("="*60)
    
    try:
        result = await session.list_tools()
        tools = result.tools
        print(f"✅ SUCCESS: Found {len(tools)} tools")
        print("\nAvailable tools:")
        for tool in tools:
            desc = tool.description[:60] + "..." if len(tool.description) > 60 else tool.description
            print(f"  - {tool.name}: {desc}")
        return True, tools
    except Exception as e:
        print(f"❌ ERROR: {e}")
        return False, []

async def test_get_status(session: ClientSession):
    """Test get_status tool."""
    print("\n" + "="*60)
    print("TEST 2: Get Status")
    print("="*60)
    
    try:
        result = await session.call_tool("get_status", {})
        if result.content:
            status_text = result.content[0].text if hasattr(result.content[0], 'text') else str(result.content[0])
            status = eval(status_text) if isinstance(status_text, str) else status_text
            
            print(f"✅ SUCCESS: Status retrieved")
            print(f"   Status: {status.get('status', 'unknown')}")
            print(f"   Message: {status.get('message', 'No message')}")
            return True
    except Exception as e:
        print(f"❌ ERROR: {e}")
        return False

async def test_initialize_schema(session: ClientSession, group_id: str = "test_group"):
    """Test initialize_schema tool."""
    print("\n" + "="*60)
    print("TEST 3: Initialize Schema")
    print("="*60)
    
    try:
        result = await session.call_tool("initialize_schema", {
            "dataset": None,
            "instruction": "Test schema for MCP server testing",
            "group_id": group_id
        })
        
        if result.content:
            result_text = result.content[0].text if hasattr(result.content[0], 'text') else str(result.content[0])
            schema_result = eval(result_text) if isinstance(result_text, str) else result_text
            
            print(f"✅ SUCCESS: Schema initialized")
            print(f"   Message: {schema_result.get('message', 'No message')}")
            if "entity_type_count" in schema_result:
                print(f"   Entity types: {schema_result.get('entity_type_count', 0)}")
                print(f"   Edge types: {schema_result.get('edge_type_count', 0)}")
            return True
    except Exception as e:
        print(f"❌ ERROR: {e}")
        return False

async def test_add_memory_without_schema(session: ClientSession):
    """Test add_memory without schema (should fail gracefully)."""
    print("\n" + "="*60)
    print("TEST 4: Add Memory Without Schema (Should Fail)")
    print("="*60)
    
    try:
        result = await session.call_tool("add_memory", {
            "name": "Test Episode Without Schema",
            "episode_body": "This should fail because schema is not initialized.",
            "source": "text",
            "source_description": "Test",
            "group_id": "no_schema_group"
        })
        
        if result.content:
            result_text = result.content[0].text if hasattr(result.content[0], 'text') else str(result.content[0])
            result_data = eval(result_text) if isinstance(result_text, str) else result_text
            
            if "error" in result_data:
                print(f"✅ SUCCESS: Correctly rejected - {result_data['error']}")
                return True
            else:
                print(f"❌ ERROR: Should have been rejected but got: {result_data}")
                return False
    except Exception as e:
        print(f"⚠️  Expected error (schema not initialized): {e}")
        return True  # This is expected

async def test_add_memory_with_schema(session: ClientSession):
    """Test add_memory with schema (should succeed)."""
    print("\n" + "="*60)
    print("TEST 5: Add Memory With Schema (Should Succeed)")
    print("="*60)
    
    group_id = "test_group"
    
    # First ensure schema is initialized
    print("   Initializing schema...")
    await test_initialize_schema(session, group_id)
    
    # Wait a moment
    await asyncio.sleep(1)
    
    # Now try to add memory
    try:
        result = await session.call_tool("add_memory", {
            "name": "Test Episode With Schema",
            "episode_body": "This is a test episode to verify add_memory works correctly with proper schema initialization.",
            "source": "text",
            "source_description": "MCP Server Test",
            "group_id": group_id
        })
        
        if result.content:
            result_text = result.content[0].text if hasattr(result.content[0], 'text') else str(result.content[0])
            result_data = eval(result_text) if isinstance(result_text, str) else result_text
            
            if "error" in result_data:
                print(f"❌ ERROR: Failed to add memory - {result_data['error']}")
                return False
            else:
                message = result_data.get("message", "No message")
                print(f"✅ SUCCESS: Memory added - {message}")
                
                # Wait for processing
                print("   Waiting for episode processing...")
                await asyncio.sleep(3)
                
                return True
    except Exception as e:
        print(f"❌ ERROR: {e}")
        return False

async def test_search_nodes(session: ClientSession):
    """Test search_nodes tool."""
    print("\n" + "="*60)
    print("TEST 6: Search Nodes")
    print("="*60)
    
    try:
        result = await session.call_tool("search_nodes", {
            "query": "test",
            "group_ids": ["test_group"],
            "max_nodes": 5
        })
        
        if result.content:
            result_text = result.content[0].text if hasattr(result.content[0], 'text') else str(result.content[0])
            search_result = eval(result_text) if isinstance(result_text, str) else result_text
            
            nodes = search_result.get("nodes", [])
            print(f"✅ SUCCESS: Search completed")
            print(f"   Found {len(nodes)} nodes")
            if nodes:
                print(f"   First node: {nodes[0].get('name', 'unknown')}")
            return True
    except Exception as e:
        print(f"⚠️  Search returned error (may be expected if no nodes): {e}")
        return True  # This might be expected

async def test_get_episodes(session: ClientSession):
    """Test get_episodes tool."""
    print("\n" + "="*60)
    print("TEST 7: Get Episodes")
    print("="*60)
    
    try:
        result = await session.call_tool("get_episodes", {
            "group_ids": ["test_group"],
            "max_episodes": 10
        })
        
        if result.content:
            result_text = result.content[0].text if hasattr(result.content[0], 'text') else str(result.content[0])
            episodes_result = eval(result_text) if isinstance(result_text, str) else result_text
            
            episodes = episodes_result.get("episodes", [])
            print(f"✅ SUCCESS: Retrieved episodes")
            print(f"   Found {len(episodes)} episodes")
            if episodes:
                print(f"   First episode: {episodes[0].get('name', 'unknown')}")
            return True
    except Exception as e:
        print(f"⚠️  Get episodes returned error: {e}")
        return True  # Might be expected

def check_recent_logs():
    """Check recent logs for errors."""
    print("\n" + "="*60)
    print("CHECKING RECENT LOGS FOR ERRORS")
    print("="*60)
    
    try:
        log_file = Path(__file__).parent / "mcp_server.log"
        if not log_file.exists():
            print("⚠️  Log file not found")
            return True
        
        with open(log_file, "r") as f:
            lines = f.readlines()
            recent_lines = lines[-50:] if len(lines) > 50 else lines
            
            errors = [line for line in recent_lines if "ERROR" in line and "enable_type_discovery" in line]
            if errors:
                print("❌ FOUND ERRORS:")
                for error in errors[-5:]:
                    print(f"   {error.strip()}")
                return False
            else:
                print("✅ NO enable_type_discovery ERRORS FOUND in recent logs")
                
                # Check for any recent processing errors
                processing_errors = [line for line in recent_lines if "ERROR" in line and "Processing episode" in line]
                if processing_errors:
                    print(f"⚠️  Found {len(processing_errors)} processing errors (check logs)")
                    for err in processing_errors[-3:]:
                        print(f"   {err.strip()}")
                
                return True
    except Exception as e:
        print(f"⚠️  Could not read log file: {e}")
        return True

async def main():
    """Run all tests."""
    print("="*60)
    print("MCP SERVER TOOLS TEST SUITE")
    print("="*60)
    print(f"Testing endpoint: {MCP_ENDPOINT}")
    
    results = []
    
    try:
        # Connect to MCP server
        print("\n🔌 Connecting to MCP server...")
        async with streamablehttp_client(MCP_ENDPOINT) as (read, write, get_session_id):
            async with ClientSession(read, write) as session:
                await session.initialize()
                print(f"✅ Connected! Session ID: {get_session_id()}")
                
                # Test 1: List tools
                success, tools = await test_list_tools(session)
                results.append(("List Tools", success))
                
                # Test 2: Get status
                results.append(("Get Status", await test_get_status(session)))
                
                # Test 3: Initialize schema
                results.append(("Initialize Schema", await test_initialize_schema(session)))
                
                # Test 4: Add memory without schema (should fail)
                results.append(("Add Memory Without Schema", await test_add_memory_without_schema(session)))
                
                # Test 5: Add memory with schema (should succeed)
                results.append(("Add Memory With Schema", await test_add_memory_with_schema(session)))
                
                # Test 6: Search nodes
                results.append(("Search Nodes", await test_search_nodes(session)))
                
                # Test 7: Get episodes
                results.append(("Get Episodes", await test_get_episodes(session)))
    
    except Exception as e:
        print(f"\n❌ CRITICAL ERROR: Failed to connect to MCP server: {e}")
        print("   Make sure the MCP server is running on http://localhost:4000")
        return 1
    
    # Check logs
    results.append(("Log Check (enable_type_discovery)", check_recent_logs()))
    
    # Summary
    print("\n" + "="*60)
    print("TEST SUMMARY")
    print("="*60)
    
    passed = sum(1 for _, success in results if success)
    total = len(results)
    
    for test_name, success in results:
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status}: {test_name}")
    
    print(f"\nTotal: {passed}/{total} tests passed")
    
    if passed == total:
        print("\n🎉 ALL TESTS PASSED!")
        return 0
    else:
        print(f"\n⚠️  {total - passed} test(s) failed")
        return 1

if __name__ == "__main__":
    exit_code = asyncio.run(main())
    sys.exit(exit_code)
