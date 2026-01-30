import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '../components/ui/avatar';
import { ScrollArea } from '../components/ui/scroll-area';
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
  FileText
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
  const [groupName, setGroupName] = useState('');
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [isRecording, setIsRecording] = useState(false);
  const [editingMessage, setEditingMessage] = useState(null);
  const [editContent, setEditContent] = useState('');
  const [playingAudio, setPlayingAudio] = useState(null);
  
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const audioRef = useRef(null);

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
    fetchConversations();
    fetchUsers();
  }, [fetchConversations, fetchUsers]);

  // Polling for new messages
  useEffect(() => {
    if (!selectedConv) return;
    
    const interval = setInterval(() => {
      fetchMessages(selectedConv.id);
    }, 3000);

    return () => clearInterval(interval);
  }, [selectedConv, fetchMessages]);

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

  // Start new conversation
  const startNewChat = async (otherUser) => {
    try {
      const response = await axios.post(`${API}/conversations`, {
        participant_ids: [otherUser.id],
        is_group: false
      });
      setConversations([response.data, ...conversations]);
      setSelectedConv(response.data);
      setShowNewChat(false);
    } catch (error) {
      toast.error('فشل إنشاء المحادثة');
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

  return (
    <div className="h-screen flex bg-background" dir="rtl">
      {/* Sidebar */}
      <div className="w-80 border-l border-border flex flex-col bg-card">
        {/* Header */}
        <div className="p-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Avatar className="w-10 h-10">
              <AvatarImage src={user?.avatar} />
              <AvatarFallback className="bg-primary text-primary-foreground">
                {user?.name?.charAt(0)}
              </AvatarFallback>
            </Avatar>
            <span className="font-tajawal font-semibold">{user?.name}</span>
          </div>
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
              <Plus className="w-4 h-4 me-1" />
              محادثة جديدة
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
                    <AvatarImage src={getConvAvatar(conv)} />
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
        {selectedConv ? (
          <>
            {/* Chat Header */}
            <div className="p-4 border-b border-border bg-card flex items-center gap-3">
              <Avatar>
                <AvatarImage src={getConvAvatar(selectedConv)} />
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
                      {/* Sender name for groups */}
                      {selectedConv.is_group && msg.sender_id !== user?.id && (
                        <p className="text-xs font-medium mb-1 opacity-80">{msg.sender_name}</p>
                      )}

                      {/* Message content */}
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
                              className="max-w-full rounded-lg"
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

                      {/* Message time and actions */}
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
            </div>
          </div>
        )}
      </div>

      {/* New Chat Modal */}
      {showNewChat && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowNewChat(false)}>
          <div className="bg-card rounded-xl p-6 w-full max-w-md m-4 animate-slide-up" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-tajawal font-semibold">محادثة جديدة</h2>
              <Button variant="ghost" size="icon" onClick={() => setShowNewChat(false)}>
                <X className="w-5 h-5" />
              </Button>
            </div>
            <ScrollArea className="h-64">
              <div className="space-y-2">
                {users.map((u) => (
                  <div
                    key={u.id}
                    onClick={() => startNewChat(u)}
                    className="flex items-center gap-3 p-3 rounded-lg cursor-pointer hover:bg-secondary transition-colors"
                    data-testid={`user-select-${u.id}`}
                  >
                    <Avatar>
                      <AvatarImage src={u.avatar} />
                      <AvatarFallback className="bg-primary/20 text-primary">
                        {u.name?.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="font-almarai font-medium">{u.name}</p>
                      <p className="text-sm text-muted-foreground">{u.email}</p>
                    </div>
                  </div>
                ))}
              </div>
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
                        <AvatarImage src={u.avatar} />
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

      {/* Hidden audio element */}
      <audio ref={audioRef} onEnded={() => setPlayingAudio(null)} />
    </div>
  );
};

export default ChatPage;
