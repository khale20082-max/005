#!/usr/bin/env python3
"""
Backend API Testing for Arabic Chat Application (تواصل)
Tests all authentication, friend requests, AI assistant, and admin functionality
"""

import requests
import sys
import json
from datetime import datetime
import time

class ArabicChatAPITester:
    def __init__(self, base_url="https://tawasul-22.preview.emergentagent.com/api"):
        self.base_url = base_url
        self.user_token = None
        self.admin_token = None
        self.tests_run = 0
        self.tests_passed = 0
        self.test_results = []
        
        # Test credentials from requirements
        self.test_user = {
            "email": "newuser@test.com",
            "password": "test123456", 
            "name": "مستخدم جديد"
        }
        self.existing_user = {
            "email": "test@example.com",
            "password": "123456"
        }
        self.admin_password = "admin123"

    def log_test(self, name, success, details="", response_data=None):
        """Log test result"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
            print(f"✅ {name} - PASSED")
        else:
            print(f"❌ {name} - FAILED: {details}")
        
        self.test_results.append({
            "test": name,
            "success": success,
            "details": details,
            "response": response_data
        })

    def run_api_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.base_url}/{endpoint}"
        test_headers = {'Content-Type': 'application/json'}
        
        if headers:
            test_headers.update(headers)
        
        if self.user_token and 'Authorization' not in test_headers:
            test_headers['Authorization'] = f'Bearer {self.user_token}'

        try:
            print(f"\n🔍 Testing {name}...")
            print(f"   URL: {url}")
            print(f"   Method: {method}")
            
            if method == 'GET':
                response = requests.get(url, headers=test_headers, timeout=30)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=test_headers, timeout=30)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=test_headers, timeout=30)
            elif method == 'DELETE':
                response = requests.delete(url, headers=test_headers, timeout=30)

            print(f"   Status: {response.status_code}")
            
            success = response.status_code == expected_status
            response_data = None
            
            try:
                response_data = response.json()
                if success:
                    print(f"   Response: {json.dumps(response_data, ensure_ascii=False)[:200]}...")
            except:
                response_data = response.text[:200] if response.text else "No response body"

            self.log_test(name, success, 
                         f"Expected {expected_status}, got {response.status_code}" if not success else "",
                         response_data)
            
            return success, response_data

        except Exception as e:
            error_msg = f"Request failed: {str(e)}"
            print(f"   Error: {error_msg}")
            self.log_test(name, False, error_msg)
            return False, {}

    def test_user_registration(self):
        """Test user registration with Arabic name"""
        print("\n" + "="*50)
        print("TESTING USER REGISTRATION")
        print("="*50)
        
        success, response = self.run_api_test(
            "User Registration",
            "POST",
            "auth/register",
            200,
            data=self.test_user
        )
        
        if success and 'token' in response:
            self.user_token = response['token']
            print(f"   ✅ Got user token: {self.user_token[:20]}...")
            return True
        return False

    def test_user_login(self):
        """Test user login"""
        print("\n" + "="*50)
        print("TESTING USER LOGIN")
        print("="*50)
        
        # Try with existing user first
        success, response = self.run_api_test(
            "User Login (Existing)",
            "POST", 
            "auth/login",
            200,
            data=self.existing_user
        )
        
        if success and 'token' in response:
            self.user_token = response['token']
            print(f"   ✅ Got user token: {self.user_token[:20]}...")
            return True
            
        # If existing user fails, try with newly registered user
        success, response = self.run_api_test(
            "User Login (New User)",
            "POST",
            "auth/login", 
            200,
            data=self.test_user
        )
        
        if success and 'token' in response:
            self.user_token = response['token']
            print(f"   ✅ Got user token: {self.user_token[:20]}...")
            return True
            
        return False

    def test_get_current_user(self):
        """Test getting current user info"""
        return self.run_api_test(
            "Get Current User",
            "GET",
            "auth/me",
            200
        )[0]

    def test_get_users(self):
        """Test getting all users"""
        return self.run_api_test(
            "Get All Users",
            "GET", 
            "users",
            200
        )[0]

    def test_friend_requests(self):
        """Test friend request functionality"""
        print("\n" + "="*50)
        print("TESTING FRIEND REQUESTS")
        print("="*50)
        
        # First get users to find someone to send request to
        success, users_data = self.run_api_test(
            "Get Users for Friend Request",
            "GET",
            "users", 
            200
        )
        
        if not success or not users_data:
            print("   ❌ Cannot test friend requests - no users available")
            return False
            
        # Find a user to send request to (not ourselves)
        target_user = None
        for user in users_data:
            if user.get('email') != self.test_user['email'] and user.get('email') != self.existing_user['email']:
                target_user = user
                break
                
        if not target_user:
            print("   ⚠️  No other users found to send friend request to")
            # Create a dummy request test
            self.run_api_test(
                "Send Friend Request (No Target)",
                "POST",
                "friend-requests",
                404,  # Expect 404 for non-existent user
                data={"to_user_id": "dummy-user-id", "message": "مرحبا"}
            )
        else:
            # Send friend request
            self.run_api_test(
                "Send Friend Request",
                "POST", 
                "friend-requests",
                200,
                data={"to_user_id": target_user['id'], "message": "مرحبا، أريد التحدث معك"}
            )
        
        # Get received requests
        self.run_api_test(
            "Get Received Friend Requests",
            "GET",
            "friend-requests/received",
            200
        )
        
        # Get sent requests  
        self.run_api_test(
            "Get Sent Friend Requests",
            "GET",
            "friend-requests/sent", 
            200
        )
        
        return True

    def test_ai_assistant(self):
        """Test AI assistant functionality"""
        print("\n" + "="*50)
        print("TESTING AI ASSISTANT")
        print("="*50)
        
        # Test AI chat
        success, response = self.run_api_test(
            "AI Assistant Chat",
            "POST",
            "ai/chat",
            200,
            data={
                "message": "مرحبا، كيف يمكنك مساعدتي؟",
                "conversation_context": []
            }
        )
        
        if success:
            print("   ✅ AI Assistant is working")
            # Wait a bit for AI response
            time.sleep(2)
        
        # Test AI suggestion
        self.run_api_test(
            "AI Suggestion",
            "POST", 
            "ai/suggest",
            200,
            data={
                "message": "اقترح رداً مناسباً",
                "conversation_context": [
                    {"content": "مرحبا", "sender_name": "أحمد", "is_mine": False}
                ]
            }
        )
        
        return success

    def test_admin_functionality(self):
        """Test admin panel functionality"""
        print("\n" + "="*50)
        print("TESTING ADMIN FUNCTIONALITY")
        print("="*50)
        
        # Admin login
        success, response = self.run_api_test(
            "Admin Login",
            "POST",
            "admin/login", 
            200,
            data={"password": self.admin_password}
        )
        
        if success and 'token' in response:
            self.admin_token = response['token']
            print(f"   ✅ Got admin token: {self.admin_token[:20]}...")
            
            # Test admin endpoints with admin token
            admin_headers = {'Authorization': f'Bearer {self.admin_token}'}
            
            # Get admin stats
            self.run_api_test(
                "Admin Stats",
                "GET",
                "admin/stats",
                200,
                headers=admin_headers
            )
            
            # Get admin users
            self.run_api_test(
                "Admin Get Users", 
                "GET",
                "admin/users",
                200,
                headers=admin_headers
            )
            
            # Get admin conversations
            self.run_api_test(
                "Admin Get Conversations",
                "GET", 
                "admin/conversations",
                200,
                headers=admin_headers
            )
            
            return True
        else:
            print(f"   ❌ Admin login failed with password: {self.admin_password}")
            return False

    def test_conversations(self):
        """Test conversation functionality"""
        print("\n" + "="*50)
        print("TESTING CONVERSATIONS")
        print("="*50)
        
        # Get conversations
        self.run_api_test(
            "Get Conversations",
            "GET",
            "conversations",
            200
        )
        
        return True

    def test_search_functionality(self):
        """Test search functionality"""
        print("\n" + "="*50)
        print("TESTING SEARCH")
        print("="*50)
        
        # Search users
        self.run_api_test(
            "Search Users",
            "GET",
            "search/users?q=test",
            200
        )
        
        # Search messages
        self.run_api_test(
            "Search Messages", 
            "GET",
            "search/messages?q=مرحبا",
            200
        )
        
        return True

    def run_all_tests(self):
        """Run all backend tests"""
        print("🚀 Starting Arabic Chat Backend API Tests")
        print(f"📡 Base URL: {self.base_url}")
        print(f"⏰ Started at: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
        
        try:
            # Test authentication flow
            if not self.test_user_registration():
                print("⚠️  Registration failed, trying login...")
            
            if not self.test_user_login():
                print("❌ Cannot proceed without authentication")
                return False
                
            # Test authenticated endpoints
            self.test_get_current_user()
            self.test_get_users()
            self.test_friend_requests()
            self.test_conversations()
            self.test_search_functionality()
            
            # Test AI assistant
            self.test_ai_assistant()
            
            # Test admin functionality
            self.test_admin_functionality()
            
        except Exception as e:
            print(f"❌ Test suite failed with error: {str(e)}")
            return False
        
        # Print summary
        print("\n" + "="*60)
        print("📊 TEST SUMMARY")
        print("="*60)
        print(f"Total Tests: {self.tests_run}")
        print(f"Passed: {self.tests_passed}")
        print(f"Failed: {self.tests_run - self.tests_passed}")
        print(f"Success Rate: {(self.tests_passed/self.tests_run*100):.1f}%")
        
        # Print failed tests
        failed_tests = [t for t in self.test_results if not t['success']]
        if failed_tests:
            print("\n❌ FAILED TESTS:")
            for test in failed_tests:
                print(f"   • {test['test']}: {test['details']}")
        
        print(f"\n⏰ Completed at: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
        
        return self.tests_passed == self.tests_run

def main():
    """Main test runner"""
    tester = ArabicChatAPITester()
    success = tester.run_all_tests()
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())