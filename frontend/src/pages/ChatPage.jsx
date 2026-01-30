import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '../components/ui/avatar';
import { ScrollArea } from '../components/ui/scroll-area';
import { Badge } from '../components/ui/badge';
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from '../components/ui/dropdown-menu';
import { toast } from 'sonner';
import { 
  MessageCircle, 
  Send, 
  Image, 
  Mic, 
  MicOff,
  MoreVertical, 
  Users, 
  Settings, 
  LogOut,
  Search,
  Plus,
  Trash2,
  Edit3,
  X,
  Play,
  Pause,
  FileText,
  UserPlus,
  Bell,
  Check,
  Bot,
  Sparkles,
  Mail,
  Phone
} from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const ChatPage = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [conversations, setConversations] = useState([]);
  const [selectedConv, setSelectedConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [users, setUsers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showNewChat, setShowNewChat] = useState(false);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showRequestsModal, setShowRequestsModal] = useState(false);
  const [showAIModal, setShowAIModal] = useState(false);
  const [showImageModal, setShowImageModal] = useState(null);
  const [showUserProfile, setShowUserProfile] = useState(null);
  const [groupName, setGroupName] = useState('');
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [isRecording, setIsRecording] = useState(false);
  const [editingMessage, setEditingMessage] = useState(null);
  const [editContent, setEditContent] = useState('');
  const [playingAudio, setPlayingAudio] = useState(null);
  const [friendRequests, setFriendRequests] = useState([]);
  const [requestMessage, setRequestMessage] = useState('');
  const [aiMessage, setAIMessage] = useState('');
  const [aiResponse, setAIResponse] = useState('');
  const [aiLoading, setAILoading] = useState(false);
  const [aiChatMessages, setAiChatMessages] = useState([]);
  const [aiChatInput, setAiChatInput] = useState('');
  const [aiChatLoading, setAiChatLoading] = useState(false);
  
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const audioRef = useRef(null);

  // AI Settings State
  const [aiSettings, setAiSettings] = useState({
    name: 'مساعد خلودة المز',
    subtitle: 'تحدث مع الذكاء الاصطناعي',
    welcome_message: 'معك مساعد خلودة المز',
    avatar: ''
  });

  // Fetch AI Settings
  const fetchAISettings = useCallback(async () => {
    try {
      const response = await axios.get(`${API}/ai/settings`);
      setAiSettings(response.data);
    } catch (error) {
      console.error('Error fetching AI settings:', error);
    }
  }, []);

  // Fetch conversations
  const fetchConversations = useCallback(async () => {
    try {
      const response = await axios.get(`${API}/conversations`);
      setConversations(response.data);
    } catch (error) {
      console.error('Error fetching conversations:', error);
    }
  }, []);

  // Fetch users
  const fetchUsers = useCallback(async () => {
    try {
      const response = await axios.get(`${API}/users`);
      setUsers(response.data.filter(u => u.id !== user?.id));
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  }, [user?.id]);

  // Fetch friend requests
  const fetchFriendRequests = useCallback(async () => {
    try {
      const response = await axios.get(`${API}/friend-requests/received`);
      setFriendRequests(response.data);
    } catch (error) {
      console.error('Error fetching friend requests:', error);
    }
  }, []);

  // Fetch messages
  const fetchMessages = useCallback(async (convId) => {
    if (!convId) return;
    try {
      const response = await axios.get(`${API}/messages/${convId}`);
      setMessages(response.data);
    } catch (error) {
      console.error('Error fetching messages:', error);
    }
  }, []);

  useEffect(() => {
    fetchAISettings();
    fetchConversations();
    fetchUsers();
    fetchFriendRequests();
  }, [fetchConversations, fetchUsers, fetchFriendRequests]);

  // Polling for new messages
  useEffect(() => {
    if (!selectedConv) return;
    
    const interval = setInterval(() => {
      fetchMessages(selectedConv.id);
    }, 3000);

    return () => clearInterval(interval);
  }, [selectedConv, fetchMessages]);

  // Poll for friend requests
  useEffect(() => {
    const interval = setInterval(() => {
      fetchFriendRequests();
    }, 10000);
    return () => clearInterval(interval);
  }, [fetchFriendRequests]);

  useEffect(() => {
    if (selectedConv) {
      fetchMessages(selectedConv.id);
    }
  }, [selectedConv, fetchMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Send message
  const sendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !selectedConv) return;

    try {
      await axios.post(`${API}/messages`, {
        conversation_id: selectedConv.id,
        content: newMessage,
        message_type: 'text'
      });
      setNewMessage('');
      fetchMessages(selectedConv.id);
      fetchConversations();
    } catch (error) {
      toast.error('فشل إرسال الرسالة');
    }
  };

  // Upload file
  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !selectedConv) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
      const uploadRes = await axios.post(`${API}/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      const messageType = file.type.startsWith('image/') ? 'image' : 'file';
      
      await axios.post(`${API}/messages`, {
        conversation_id: selectedConv.id,
        content: file.name,
        message_type: messageType,
        file_url: uploadRes.data.file_url
      });

      fetchMessages(selectedConv.id);
      fetchConversations();
      toast.success('تم رفع الملف بنجاح');
    } catch (error) {
      toast.error('فشل رفع الملف');
    }
  };

  // Voice recording
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream);
      audioChunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = (e) => {
        audioChunksRef.current.push(e.data);
      };

      mediaRecorderRef.current.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const formData = new FormData();
        formData.append('file', audioBlob, 'voice-note.webm');

        try {
          const uploadRes = await axios.post(`${API}/upload`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
          });

          await axios.post(`${API}/messages`, {
            conversation_id: selectedConv.id,
            content: 'رسالة صوتية',
            message_type: 'voice',
            file_url: uploadRes.data.file_url
          });

          fetchMessages(selectedConv.id);
          fetchConversations();
          toast.success('تم إرسال الرسالة الصوتية');
        } catch (error) {
          toast.error('فشل إرسال الرسالة الصوتية');
        }

        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorderRef.current.start();
      setIsRecording(true);
    } catch (error) {
      toast.error('لا يمكن الوصول للميكروفون');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  // Send friend request
  const sendFriendRequest = async (otherUser) => {
    try {
      await axios.post(`${API}/friend-requests`, {
        to_user_id: otherUser.id,
        message: requestMessage
      });
      toast.success(`تم إرسال طلب المحادثة إلى ${otherUser.name}`);
      setShowNewChat(false);
      setRequestMessage('');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل إرسال الطلب');
    }
  };

  // Accept friend request
  const acceptRequest = async (requestId) => {
    try {
      const response = await axios.put(`${API}/friend-requests/${requestId}/accept`);
      toast.success('تم قبول الطلب');
      fetchFriendRequests();
      fetchConversations();
    } catch (error) {
      toast.error('فشل قبول الطلب');
    }
  };

  // Reject friend request
  const rejectRequest = async (requestId) => {
    try {
      await axios.put(`${API}/friend-requests/${requestId}/reject`);
      toast.success('تم رفض الطلب');
      fetchFriendRequests();
    } catch (error) {
      toast.error('فشل رفض الطلب');
    }
  };

  // Create group
  const createGroup = async () => {
    if (!groupName.trim() || selectedUsers.length === 0) {
      toast.error('يرجى إدخال اسم المجموعة واختيار الأعضاء');
      return;
    }

    try {
      const response = await axios.post(`${API}/conversations`, {
        participant_ids: selectedUsers.map(u => u.id),
        is_group: true,
        group_name: groupName
      });
      setConversations([response.data, ...conversations]);
      setSelectedConv(response.data);
      setShowGroupModal(false);
      setGroupName('');
      setSelectedUsers([]);
      toast.success('تم إنشاء المجموعة بنجاح');
    } catch (error) {
      toast.error('فشل إنشاء المجموعة');
    }
  };

  // Send message to AI Chat
  const sendAIChatMessage = async (e) => {
    e.preventDefault();
    if (!aiChatInput.trim()) return;
    
    const userMsg = {
      id: Date.now(),
      content: aiChatInput,
      sender: 'user',
      timestamp: new Date().toISOString()
    };
    
    setAiChatMessages(prev => [...prev, userMsg]);
    setAiChatInput('');
    setAiChatLoading(true);
    
    try {
      const response = await axios.post(`${API}/ai/chat`, {
        message: aiChatInput,
        conversation_context: aiChatMessages.slice(-10).map(m => ({
          content: m.content,
          sender_name: m.sender === 'user' ? user?.name : 'المساعد',
          is_mine: m.sender === 'user'
        }))
      });
      
      const aiMsg = {
        id: Date.now() + 1,
        content: response.data.response,
        sender: 'ai',
        timestamp: new Date().toISOString()
      };
      
      setAiChatMessages(prev => [...prev, aiMsg]);
    } catch (error) {
      toast.error('فشل الاتصال بالمساعد الذكي');
    } finally {
      setAiChatLoading(false);
    }
  };

  // Delete message
  const deleteMessage = async (msgId) => {
    try {
      await axios.delete(`${API}/messages/${msgId}`);
      fetchMessages(selectedConv.id);
      toast.success('تم حذف الرسالة');
    } catch (error) {
      toast.error('فشل حذف الرسالة');
    }
  };

  // Edit message
  const updateMessage = async () => {
    if (!editContent.trim()) return;
    try {
      await axios.put(`${API}/messages/${editingMessage}`, { content: editContent });
      setEditingMessage(null);
      setEditContent('');
      fetchMessages(selectedConv.id);
      toast.success('تم تعديل الرسالة');
    } catch (error) {
      toast.error('فشل تعديل الرسالة');
    }
  };

  // Play audio
  const toggleAudio = (url) => {
    if (playingAudio === url) {
      audioRef.current?.pause();
      setPlayingAudio(null);
    } else {
      if (audioRef.current) {
        audioRef.current.src = `${process.env.REACT_APP_BACKEND_URL}${url}`;
        audioRef.current.play();
        setPlayingAudio(url);
      }
    }
  };

  // AI Assistant
  const askAI = async () => {
    if (!aiMessage.trim()) return;
    setAILoading(true);
    try {
      const context = messages.slice(-10).map(m => ({
        content: m.content,
        sender_name: m.sender_name,
        is_mine: m.sender_id === user?.id
      }));

      const response = await axios.post(`${API}/ai/chat`, {
        message: aiMessage,
        conversation_context: context
      });
      setAIResponse(response.data.response);
    } catch (error) {
      toast.error('فشل الاتصال بالمساعد الذكي');
    } finally {
      setAILoading(false);
    }
  };

  // Use AI suggestion - renamed to avoid hook naming conflict
  const applyAISuggestion = (text) => {
    setNewMessage(text);
    setShowAIModal(false);
    setAIResponse('');
    setAIMessage('');
  };

  // Get conversation display name
  const getConvName = (conv) => {
    if (conv.is_group) return conv.group_name;
    const other = conv.participants?.find(p => p.id !== user?.id);
    return other?.name || 'محادثة';
  };

  // Get conversation avatar
  const getConvAvatar = (conv) => {
    if (conv.is_group) return conv.group_avatar;
    const other = conv.participants?.find(p => p.id !== user?.id);
    return other?.avatar;
  };

  const filteredConversations = conversations.filter(conv => {
    const name = getConvName(conv);
    return name?.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const filteredUsers = users.filter(u => 
    u.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="h-screen flex bg-background" dir="rtl">
      {/* Sidebar */}
      <div className="w-80 border-l border-border flex flex-col bg-card">
        {/* Header */}
        <div className="p-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Avatar className="w-10 h-10">
              <AvatarImage src={user?.avatar ? `${process.env.REACT_APP_BACKEND_URL}${user.avatar}` : ''} />
              <AvatarFallback className="bg-primary text-primary-foreground">
                {user?.name?.charAt(0)}
              </AvatarFallback>
            </Avatar>
            <span className="font-tajawal font-semibold">{user?.name}</span>
          </div>
          <div className="flex items-center gap-1">
            {/* Friend Requests Bell */}
            <Button
              variant="ghost"
              size="icon"
              className="relative"
              onClick={() => setShowRequestsModal(true)}
              data-testid="requests-btn"
            >
              <Bell className="w-5 h-5" />
              {friendRequests.length > 0 && (
                <Badge className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs bg-accent">
                  {friendRequests.length}
                </Badge>
              )}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" data-testid="menu-btn">
                  <MoreVertical className="w-5 h-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuItem onClick={() => navigate('/profile')} data-testid="profile-menu-item">
                  <Settings className="w-4 h-4 me-2" />
                  الملف الشخصي
                </DropdownMenuItem>
                <DropdownMenuItem onClick={logout} data-testid="logout-menu-item">
                  <LogOut className="w-4 h-4 me-2" />
                  تسجيل الخروج
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Search and Actions */}
        <div className="p-3 space-y-2">
          <div className="relative">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="بحث في المحادثات..."
              className="pe-10 bg-secondary"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              data-testid="search-conversations-input"
            />
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() => setShowNewChat(true)}
              data-testid="new-chat-btn"
            >
              <UserPlus className="w-4 h-4 me-1" />
              طلب محادثة
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() => setShowGroupModal(true)}
              data-testid="new-group-btn"
            >
              <Users className="w-4 h-4 me-1" />
              مجموعة
            </Button>
          </div>
        </div>

        {/* Conversations List */}
        <ScrollArea className="flex-1">
          <div className="p-2 space-y-1">
            {/* AI Chat Option */}
            <div
              onClick={() => {
                setSelectedConv({ id: 'ai-chat', is_group: false, is_ai: true });
                setMessages([]);
              }}
              className={`p-3 rounded-lg cursor-pointer transition-colors hover-lift ${
                selectedConv?.id === 'ai-chat' 
                  ? 'bg-primary/10 border border-primary/20' 
                  : 'hover:bg-secondary'
              }`}
              data-testid="ai-chat-conversation"
            >
              <div className="flex items-center gap-3">
                {aiSettings.avatar ? (
                  <img 
                    src={`${process.env.REACT_APP_BACKEND_URL}${aiSettings.avatar}`}
                    alt={aiSettings.name}
                    className="w-10 h-10 rounded-full object-cover"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center">
                    <Bot className="w-5 h-5 text-white" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-almarai font-medium">{aiSettings.name}</p>
                  <p className="text-sm text-muted-foreground truncate">
                    {aiSettings.subtitle}
                  </p>
                </div>
                <Sparkles className="w-4 h-4 text-accent" />
              </div>
            </div>

            {filteredConversations.map((conv) => (
              <div
                key={conv.id}
                onClick={() => setSelectedConv(conv)}
                className={`p-3 rounded-lg cursor-pointer transition-colors hover-lift ${
                  selectedConv?.id === conv.id 
                    ? 'bg-primary/10 border border-primary/20' 
                    : 'hover:bg-secondary'
                }`}
                data-testid={`conversation-item-${conv.id}`}
              >
                <div className="flex items-center gap-3">
                  <Avatar>
                    <AvatarImage src={getConvAvatar(conv) ? `${process.env.REACT_APP_BACKEND_URL}${getConvAvatar(conv)}` : ''} />
                    <AvatarFallback className="bg-primary/20 text-primary">
                      {conv.is_group ? <Users className="w-4 h-4" /> : getConvName(conv)?.charAt(0)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="font-almarai font-medium truncate">{getConvName(conv)}</p>
                    <p className="text-sm text-muted-foreground truncate">
                      {conv.last_message?.content || 'لا توجد رسائل'}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col">
        {selectedConv?.is_ai ? (
          /* AI Chat Interface */
          <>
            {/* AI Chat Header */}
            <div className="p-4 border-b border-border bg-card flex items-center gap-3">
              {aiSettings.avatar ? (
                <img 
                  src={`${process.env.REACT_APP_BACKEND_URL}${aiSettings.avatar}`}
                  alt={aiSettings.name}
                  className="w-12 h-12 rounded-full object-cover"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center">
                  <Bot className="w-6 h-6 text-white" />
                </div>
              )}
              <div>
                <h2 className="font-tajawal font-semibold">{aiSettings.name}</h2>
                <p className="text-sm text-muted-foreground">{aiSettings.subtitle}</p>
              </div>
            </div>

            {/* AI Messages */}
            <ScrollArea className="flex-1 p-4">
              <div className="space-y-4">
                {/* Welcome Message */}
                {aiChatMessages.length === 0 && (
                  <div className="text-center py-8">
                    {aiSettings.avatar ? (
                      <img 
                        src={`${process.env.REACT_APP_BACKEND_URL}${aiSettings.avatar}`}
                        alt={aiSettings.name}
                        className="w-20 h-20 mx-auto rounded-full object-cover mb-4"
                      />
                    ) : (
                      <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center mb-4">
                        <Sparkles className="w-10 h-10 text-primary" />
                      </div>
                    )}
                    <h3 className="text-xl font-tajawal font-semibold mb-2">{aiSettings.welcome_message}</h3>
                    <p className="text-muted-foreground max-w-md mx-auto font-almarai">
                      يمكنني مساعدتك في المحادثات، اقتراح ردود، الإجابة على أسئلتك، أو مجرد الدردشة معك. جرب أن تسألني أي شيء!
                    </p>
                    <div className="flex flex-wrap justify-center gap-2 mt-4">
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => setAiChatInput('أخبرني نكتة')}
                      >
                        أخبرني نكتة 😄
                      </Button>
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => setAiChatInput('ما هي أفضل طريقة لبدء محادثة؟')}
                      >
                        نصائح للمحادثة 💬
                      </Button>
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => setAiChatInput('أريد أن أتعلم شيئاً جديداً')}
                      >
                        علمني شيئاً 📚
                      </Button>
                    </div>
                  </div>
                )}

                {aiChatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.sender === 'user' ? 'justify-start' : 'justify-end'}`}
                  >
                    <div
                      className={`max-w-[70%] ${
                        msg.sender === 'user'
                          ? 'chat-bubble-sent'
                          : 'bg-gradient-to-br from-primary/10 to-accent/10 text-foreground rounded-2xl rounded-tr-sm'
                      } px-4 py-3 animate-fade-in`}
                    >
                      {msg.sender === 'ai' && (
                        <div className="flex items-center gap-2 mb-2 text-primary">
                          <Bot className="w-4 h-4" />
                          <span className="text-xs font-medium">{aiSettings.name}</span>
                        </div>
                      )}
                      <p className="font-almarai whitespace-pre-wrap">{msg.content}</p>
                      <span className="text-[10px] opacity-60 mt-1 block">
                        {new Date(msg.timestamp).toLocaleTimeString('ar-SA', {
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>
                    </div>
                  </div>
                ))}

                {aiChatLoading && (
                  <div className="flex justify-end">
                    <div className="bg-gradient-to-br from-primary/10 to-accent/10 rounded-2xl rounded-tr-sm px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="animate-pulse flex gap-1">
                          <div className="w-2 h-2 bg-primary rounded-full"></div>
                          <div className="w-2 h-2 bg-primary rounded-full animation-delay-200"></div>
                          <div className="w-2 h-2 bg-primary rounded-full animation-delay-400"></div>
                        </div>
                        <span className="text-sm text-muted-foreground">يكتب...</span>
                      </div>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            </ScrollArea>

            {/* AI Chat Input */}
            <div className="p-4 border-t border-border bg-card">
              <form onSubmit={sendAIChatMessage} className="flex items-center gap-2">
                <Input
                  placeholder="اكتب رسالتك للمساعد الذكي..."
                  className="flex-1"
                  value={aiChatInput}
                  onChange={(e) => setAiChatInput(e.target.value)}
                  disabled={aiChatLoading}
                  data-testid="ai-chat-input"
                />
                <Button 
                  type="submit" 
                  size="icon" 
                  className="rounded-full bg-gradient-to-br from-primary to-accent hover:opacity-90" 
                  disabled={aiChatLoading || !aiChatInput.trim()}
                  data-testid="ai-chat-send-btn"
                >
                  <Send className="w-5 h-5 rtl-flip" />
                </Button>
              </form>
            </div>
          </>
        ) : selectedConv ? (
          <>
            {/* Chat Header */}
            <div className="p-4 border-b border-border bg-card flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div 
                  className={`flex items-center gap-3 ${!selectedConv.is_group ? 'cursor-pointer' : ''}`}
                  onClick={() => {
                    if (!selectedConv.is_group) {
                      const other = selectedConv.participants?.find(p => p.id !== user?.id);
                      if (other) setShowUserProfile(other);
                    }
                  }}
                >
                  <Avatar>
                    <AvatarImage src={getConvAvatar(selectedConv) ? `${process.env.REACT_APP_BACKEND_URL}${getConvAvatar(selectedConv)}` : ''} />
                    <AvatarFallback className="bg-primary/20 text-primary">
                      {selectedConv.is_group ? <Users className="w-4 h-4" /> : getConvName(selectedConv)?.charAt(0)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <h2 className="font-tajawal font-semibold">{getConvName(selectedConv)}</h2>
                    {selectedConv.is_group && (
                      <p className="text-sm text-muted-foreground">
                        {selectedConv.participants?.length} أعضاء
                      </p>
                    )}
                  </div>
                </div>
              </div>
              {/* AI Assistant Button */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowAIModal(true)}
                className="gap-2"
                data-testid="ai-assistant-btn"
              >
                <Bot className="w-4 h-4" />
                اقتراحات ذكية
              </Button>
            </div>

            {/* Messages */}
            <ScrollArea className="flex-1 p-4">
              <div className="space-y-4">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.sender_id === user?.id ? 'justify-start' : 'justify-end'}`}
                  >
                    <div
                      className={`max-w-[70%] ${
                        msg.sender_id === user?.id
                          ? 'chat-bubble-sent'
                          : 'chat-bubble-received'
                      } px-4 py-3 relative group animate-fade-in`}
                      data-testid={`message-${msg.id}`}
                    >
                      {selectedConv.is_group && msg.sender_id !== user?.id && (
                        <p 
                          className="text-xs font-medium mb-1 opacity-80 cursor-pointer hover:underline"
                          onClick={() => {
                            const sender = users.find(u => u.id === msg.sender_id) || 
                              selectedConv.participants?.find(p => p.id === msg.sender_id);
                            if (sender) setShowUserProfile(sender);
                          }}
                        >
                          {msg.sender_name}
                        </p>
                      )}

                      {editingMessage === msg.id ? (
                        <div className="flex items-center gap-2">
                          <Input
                            value={editContent}
                            onChange={(e) => setEditContent(e.target.value)}
                            className="text-sm"
                            autoFocus
                          />
                          <Button size="sm" onClick={updateMessage}>حفظ</Button>
                          <Button size="sm" variant="ghost" onClick={() => setEditingMessage(null)}>
                            <X className="w-4 h-4" />
                          </Button>
                        </div>
                      ) : (
                        <>
                          {msg.message_type === 'text' && (
                            <p className="font-almarai">{msg.content}</p>
                          )}
                          {msg.message_type === 'image' && (
                            <img
                              src={`${process.env.REACT_APP_BACKEND_URL}${msg.file_url}`}
                              alt="صورة"
                              className="max-w-full rounded-lg cursor-pointer hover:opacity-90 transition-opacity"
                              onClick={() => setShowImageModal(`${process.env.REACT_APP_BACKEND_URL}${msg.file_url}`)}
                            />
                          )}
                          {msg.message_type === 'voice' && (
                            <div className="flex items-center gap-2">
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                onClick={() => toggleAudio(msg.file_url)}
                              >
                                {playingAudio === msg.file_url ? (
                                  <Pause className="w-4 h-4" />
                                ) : (
                                  <Play className="w-4 h-4" />
                                )}
                              </Button>
                              <span className="text-sm">رسالة صوتية</span>
                            </div>
                          )}
                          {msg.message_type === 'file' && (
                            <a
                              href={`${process.env.REACT_APP_BACKEND_URL}${msg.file_url}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-2 hover:underline"
                            >
                              <FileText className="w-4 h-4" />
                              <span>{msg.content}</span>
                            </a>
                          )}
                        </>
                      )}

                      <div className="flex items-center justify-between mt-1">
                        <span className="text-[10px] opacity-60">
                          {new Date(msg.created_at).toLocaleTimeString('ar-SA', {
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                          {msg.updated_at && ' (معدلة)'}
                        </span>
                        
                        {msg.sender_id === user?.id && !msg.is_deleted && editingMessage !== msg.id && (
                          <div className="opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-6 w-6"
                              onClick={() => {
                                setEditingMessage(msg.id);
                                setEditContent(msg.content);
                              }}
                            >
                              <Edit3 className="w-3 h-3" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-6 w-6 text-destructive"
                              onClick={() => deleteMessage(msg.id)}
                            >
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>
            </ScrollArea>

            {/* Message Input */}
            <div className="p-4 border-t border-border bg-card">
              <form onSubmit={sendMessage} className="flex items-center gap-2">
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept="image/*,.pdf,.doc,.docx"
                  onChange={handleFileUpload}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => fileInputRef.current?.click()}
                  data-testid="upload-file-btn"
                >
                  <Image className="w-5 h-5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={isRecording ? stopRecording : startRecording}
                  className={isRecording ? 'text-destructive animate-pulse' : ''}
                  data-testid="voice-record-btn"
                >
                  {isRecording ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </Button>
                <Input
                  placeholder="اكتب رسالة..."
                  className="flex-1"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  data-testid="message-input"
                />
                <Button type="submit" size="icon" className="rounded-full" data-testid="send-message-btn">
                  <Send className="w-5 h-5 rtl-flip" />
                </Button>
              </form>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <MessageCircle className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
              <h2 className="text-xl font-tajawal font-semibold text-muted-foreground">
                اختر محادثة للبدء
              </h2>
              <p className="text-sm text-muted-foreground mt-2">
                أو أرسل طلب محادثة جديد
              </p>
            </div>
          </div>
        )}
      </div>

      {/* New Chat / Friend Request Modal */}
      {showNewChat && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowNewChat(false)}>
          <div className="bg-card rounded-xl p-6 w-full max-w-md m-4 animate-slide-up" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-tajawal font-semibold">إرسال طلب محادثة</h2>
              <Button variant="ghost" size="icon" onClick={() => setShowNewChat(false)}>
                <X className="w-5 h-5" />
              </Button>
            </div>
            <div className="mb-4">
              <Input
                placeholder="رسالة مع الطلب (اختياري)"
                value={requestMessage}
                onChange={(e) => setRequestMessage(e.target.value)}
                data-testid="request-message-input"
              />
            </div>
            <ScrollArea className="h-64">
              <div className="space-y-2">
                {filteredUsers.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between p-3 rounded-lg hover:bg-secondary transition-colors"
                    data-testid={`user-select-${u.id}`}
                  >
                    <div className="flex items-center gap-3">
                      <Avatar>
                        <AvatarImage src={u.avatar ? `${process.env.REACT_APP_BACKEND_URL}${u.avatar}` : ''} />
                        <AvatarFallback className="bg-primary/20 text-primary">
                          {u.name?.charAt(0)}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-almarai font-medium">{u.name}</p>
                        <p className="text-sm text-muted-foreground">{u.bio || u.email}</p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => sendFriendRequest(u)}
                      data-testid={`send-request-${u.id}`}
                    >
                      <UserPlus className="w-4 h-4 me-1" />
                      طلب
                    </Button>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        </div>
      )}

      {/* Friend Requests Modal */}
      {showRequestsModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowRequestsModal(false)}>
          <div className="bg-card rounded-xl p-6 w-full max-w-md m-4 animate-slide-up" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-tajawal font-semibold">طلبات المحادثة</h2>
              <Button variant="ghost" size="icon" onClick={() => setShowRequestsModal(false)}>
                <X className="w-5 h-5" />
              </Button>
            </div>
            <ScrollArea className="h-64">
              {friendRequests.length > 0 ? (
                <div className="space-y-3">
                  {friendRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-4 rounded-lg bg-secondary/50"
                      data-testid={`friend-request-${req.id}`}
                    >
                      <div className="flex items-center gap-3 mb-2">
                        <Avatar>
                          <AvatarImage src={req.from_user_avatar ? `${process.env.REACT_APP_BACKEND_URL}${req.from_user_avatar}` : ''} />
                          <AvatarFallback className="bg-primary/20 text-primary">
                            {req.from_user_name?.charAt(0)}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="font-almarai font-medium">{req.from_user_name}</p>
                          {req.message && (
                            <p className="text-sm text-muted-foreground">"{req.message}"</p>
                          )}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          className="flex-1"
                          onClick={() => acceptRequest(req.id)}
                          data-testid={`accept-request-${req.id}`}
                        >
                          <Check className="w-4 h-4 me-1" />
                          قبول
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1"
                          onClick={() => rejectRequest(req.id)}
                          data-testid={`reject-request-${req.id}`}
                        >
                          <X className="w-4 h-4 me-1" />
                          رفض
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  <p className="font-almarai">لا توجد طلبات جديدة</p>
                </div>
              )}
            </ScrollArea>
          </div>
        </div>
      )}

      {/* Group Modal */}
      {showGroupModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowGroupModal(false)}>
          <div className="bg-card rounded-xl p-6 w-full max-w-md m-4 animate-slide-up" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-tajawal font-semibold">إنشاء مجموعة</h2>
              <Button variant="ghost" size="icon" onClick={() => setShowGroupModal(false)}>
                <X className="w-5 h-5" />
              </Button>
            </div>
            <div className="space-y-4">
              <Input
                placeholder="اسم المجموعة"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                data-testid="group-name-input"
              />
              <p className="text-sm text-muted-foreground">اختر الأعضاء (الحد الأقصى 15)</p>
              <ScrollArea className="h-48">
                <div className="space-y-2">
                  {users.map((u) => (
                    <div
                      key={u.id}
                      onClick={() => {
                        if (selectedUsers.find(su => su.id === u.id)) {
                          setSelectedUsers(selectedUsers.filter(su => su.id !== u.id));
                        } else if (selectedUsers.length < 14) {
                          setSelectedUsers([...selectedUsers, u]);
                        }
                      }}
                      className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-colors ${
                        selectedUsers.find(su => su.id === u.id)
                          ? 'bg-primary/10 border border-primary/20'
                          : 'hover:bg-secondary'
                      }`}
                    >
                      <Avatar>
                        <AvatarImage src={u.avatar ? `${process.env.REACT_APP_BACKEND_URL}${u.avatar}` : ''} />
                        <AvatarFallback className="bg-primary/20 text-primary">
                          {u.name?.charAt(0)}
                        </AvatarFallback>
                      </Avatar>
                      <p className="font-almarai font-medium">{u.name}</p>
                    </div>
                  ))}
                </div>
              </ScrollArea>
              <Button
                className="w-full rounded-full"
                onClick={createGroup}
                disabled={!groupName.trim() || selectedUsers.length === 0}
                data-testid="create-group-btn"
              >
                إنشاء المجموعة ({selectedUsers.length} أعضاء)
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* AI Assistant Modal */}
      {showAIModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowAIModal(false)}>
          <div className="bg-card rounded-xl p-6 w-full max-w-lg m-4 animate-slide-up" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Bot className="w-6 h-6 text-primary" />
                <h2 className="text-xl font-tajawal font-semibold">المساعد الذكي</h2>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setShowAIModal(false)}>
                <X className="w-5 h-5" />
              </Button>
            </div>
            
            <div className="space-y-4">
              <div className="flex gap-2">
                <Input
                  placeholder="اسأل المساعد أو اطلب اقتراح رد..."
                  value={aiMessage}
                  onChange={(e) => setAIMessage(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && askAI()}
                  data-testid="ai-input"
                />
                <Button onClick={askAI} disabled={aiLoading} data-testid="ai-send-btn">
                  {aiLoading ? (
                    <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></div>
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                </Button>
              </div>

              {aiResponse && (
                <div className="p-4 rounded-lg bg-secondary/50 animate-fade-in">
                  <p className="text-sm text-muted-foreground mb-2">رد المساعد:</p>
                  <p className="font-almarai whitespace-pre-wrap">{aiResponse}</p>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-3"
                    onClick={() => applyAISuggestion(aiResponse)}
                    data-testid="use-ai-suggestion-btn"
                  >
                    استخدم هذا الرد
                  </Button>
                </div>
              )}

              <div className="text-xs text-muted-foreground">
                <p>أمثلة للأسئلة:</p>
                <ul className="list-disc list-inside mt-1 space-y-1">
                  <li>اقترح رداً مناسباً</li>
                  <li>كيف أرد بأدب على هذه الرسالة؟</li>
                  <li>ساعدني في صياغة رسالة شكر</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Image Viewer Modal */}
      {showImageModal && (
        <div 
          className="fixed inset-0 bg-black/90 flex items-center justify-center z-50 p-4"
          onClick={() => setShowImageModal(null)}
        >
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-4 right-4 text-white hover:bg-white/20"
            onClick={() => setShowImageModal(null)}
          >
            <X className="w-6 h-6" />
          </Button>
          <img
            src={showImageModal}
            alt="عرض الصورة"
            className="max-w-full max-h-full object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* User Profile Modal */}
      {showUserProfile && (
        <div 
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setShowUserProfile(null)}
        >
          <div 
            className="bg-card rounded-xl p-6 w-full max-w-md animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-tajawal font-semibold">الملف الشخصي</h2>
              <Button variant="ghost" size="icon" onClick={() => setShowUserProfile(null)}>
                <X className="w-5 h-5" />
              </Button>
            </div>
            
            <div className="text-center mb-6">
              <Avatar className="w-24 h-24 mx-auto mb-4">
                <AvatarImage src={showUserProfile.avatar ? `${process.env.REACT_APP_BACKEND_URL}${showUserProfile.avatar}` : ''} />
                <AvatarFallback className="bg-primary text-primary-foreground text-3xl">
                  {showUserProfile.name?.charAt(0)}
                </AvatarFallback>
              </Avatar>
              <h3 className="text-xl font-tajawal font-bold">{showUserProfile.name}</h3>
              {showUserProfile.bio && (
                <p className="text-muted-foreground mt-2 font-almarai">{showUserProfile.bio}</p>
              )}
            </div>

            <div className="space-y-3">
              {showUserProfile.privacy_settings?.show_email && showUserProfile.email && (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-secondary/50">
                  <Mail className="w-5 h-5 text-muted-foreground" />
                  <span className="font-almarai" dir="ltr">{showUserProfile.email}</span>
                </div>
              )}
              {showUserProfile.privacy_settings?.show_phone && showUserProfile.phone && (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-secondary/50">
                  <Phone className="w-5 h-5 text-muted-foreground" />
                  <span className="font-almarai" dir="ltr">{showUserProfile.phone}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Hidden audio element */}
      <audio ref={audioRef} onEnded={() => setPlayingAudio(null)} />
    </div>
  );
};

export default ChatPage;
