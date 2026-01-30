import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Avatar, AvatarFallback, AvatarImage } from '../components/ui/avatar';
import { ScrollArea } from '../components/ui/scroll-area';
import { Switch } from '../components/ui/switch';
import { toast } from 'sonner';
import { 
  Shield, 
  Users, 
  MessageCircle, 
  BarChart3, 
  Trash2, 
  Edit3, 
  Search,
  LogOut,
  Lock,
  Eye,
  EyeOff,
  Play,
  Pause,
  Image,
  FileText,
  X,
  ArrowRight,
  Bot,
  Save,
  Sparkles
} from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const AdminPage = () => {
  const navigate = useNavigate();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [adminToken, setAdminToken] = useState(localStorage.getItem('adminToken'));
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  
  // Data states
  const [stats, setStats] = useState({ users: 0, conversations: 0, messages: 0, groups: 0 });
  const [users, setUsers] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [selectedConv, setSelectedConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [playingAudio, setPlayingAudio] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [editUserData, setEditUserData] = useState({});

  // AI Settings states
  const [aiSettings, setAiSettings] = useState({
    name: '',
    subtitle: '',
    welcome_message: '',
    system_prompt: '',
    avatar: ''
  });
  const [aiConversations, setAiConversations] = useState([]);
  const [savingAI, setSavingAI] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const audioRef = React.useRef(null);
  const aiAvatarInputRef = React.useRef(null);

  // Check authentication
  useEffect(() => {
    if (adminToken) {
      verifyToken();
    }
  }, [adminToken]);

  const verifyToken = async () => {
    try {
      axios.defaults.headers.common['Authorization'] = `Bearer ${adminToken}`;
      await axios.get(`${API}/admin/stats`);
      setIsAuthenticated(true);
      fetchAllData();
    } catch (error) {
      localStorage.removeItem('adminToken');
      setAdminToken(null);
      setIsAuthenticated(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const response = await axios.post(`${API}/admin/login`, { password });
      const token = response.data.token;
      localStorage.setItem('adminToken', token);
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      setAdminToken(token);
      setIsAuthenticated(true);
      toast.success('تم تسجيل الدخول بنجاح');
      fetchAllData();
    } catch (error) {
      toast.error('كلمة المرور غير صحيحة');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('adminToken');
    setAdminToken(null);
    setIsAuthenticated(false);
    delete axios.defaults.headers.common['Authorization'];
  };

  const fetchAllData = async () => {
    try {
      const [statsRes, usersRes, convsRes, aiSettingsRes, aiConvsRes] = await Promise.all([
        axios.get(`${API}/admin/stats`),
        axios.get(`${API}/admin/users`),
        axios.get(`${API}/admin/conversations`),
        axios.get(`${API}/admin/ai/settings`),
        axios.get(`${API}/admin/ai/conversations`)
      ]);
      setStats(statsRes.data);
      setUsers(usersRes.data);
      setConversations(convsRes.data);
      // Merge with default values to ensure avatar field exists
      setAiSettings({
        name: '',
        subtitle: '',
        welcome_message: '',
        system_prompt: '',
        avatar: '',
        ...aiSettingsRes.data
      });
      setAiConversations(aiConvsRes.data);
    } catch (error) {
      console.error('Error fetching data:', error);
    }
  };

  const saveAISettings = async () => {
    setSavingAI(true);
    try {
      await axios.put(`${API}/admin/ai/settings`, aiSettings);
      toast.success('تم حفظ إعدادات المساعد الذكي');
    } catch (error) {
      toast.error('فشل حفظ الإعدادات');
    } finally {
      setSavingAI(false);
    }
  };

  const deleteAIConversation = async (convId) => {
    try {
      await axios.delete(`${API}/admin/ai/conversations/${convId}`);
      setAiConversations(aiConversations.filter(c => c.id !== convId));
      toast.success('تم حذف المحادثة');
    } catch (error) {
      toast.error('فشل حذف المحادثة');
    }
  };

  const clearAllAIConversations = async () => {
    if (!window.confirm('هل أنت متأكد من حذف جميع محادثات الذكاء الاصطناعي؟')) return;
    try {
      await axios.delete(`${API}/admin/ai/conversations`);
      setAiConversations([]);
      toast.success('تم حذف جميع المحادثات');
    } catch (error) {
      toast.error('فشل حذف المحادثات');
    }
  };

  const handleAIAvatarUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingAvatar(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await axios.post(`${API}/admin/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      const newAvatar = response.data.file_url;
      
      // Update local state
      setAiSettings(prev => ({...prev, avatar: newAvatar}));
      
      // Save to database immediately
      await axios.put(`${API}/admin/ai/settings`, { avatar: newAvatar });
      
      toast.success('تم رفع وحفظ الصورة بنجاح');
    } catch (error) {
      toast.error('فشل رفع الصورة');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const fetchConversationMessages = async (convId) => {
    try {
      const response = await axios.get(`${API}/admin/conversations/${convId}/messages`);
      setMessages(response.data);
      setSelectedConv(convId);
    } catch (error) {
      toast.error('فشل تحميل الرسائل');
    }
  };

  const deleteUser = async (userId) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا المستخدم؟')) return;
    try {
      await axios.delete(`${API}/admin/users/${userId}`);
      setUsers(users.filter(u => u.id !== userId));
      toast.success('تم حذف المستخدم بنجاح');
      fetchAllData();
    } catch (error) {
      toast.error('فشل حذف المستخدم');
    }
  };

  const updateUser = async () => {
    try {
      await axios.put(`${API}/admin/users/${editingUser}`, editUserData);
      setEditingUser(null);
      toast.success('تم تحديث المستخدم بنجاح');
      fetchAllData();
    } catch (error) {
      toast.error('فشل تحديث المستخدم');
    }
  };

  const toggleUserStatus = async (userId, currentStatus) => {
    try {
      await axios.put(`${API}/admin/users/${userId}`, { is_active: !currentStatus });
      fetchAllData();
      toast.success(currentStatus ? 'تم تعطيل الحساب' : 'تم تفعيل الحساب');
    } catch (error) {
      toast.error('فشل تغيير حالة الحساب');
    }
  };

  const deleteMessage = async (msgId) => {
    if (!window.confirm('هل أنت متأكد من حذف هذه الرسالة؟')) return;
    try {
      await axios.delete(`${API}/admin/messages/${msgId}`);
      setMessages(messages.filter(m => m.id !== msgId));
      toast.success('تم حذف الرسالة بنجاح');
    } catch (error) {
      toast.error('فشل حذف الرسالة');
    }
  };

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

  const filteredUsers = users.filter(u => 
    u.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredConversations = conversations.filter(c => {
    const name = c.is_group ? c.group_name : c.participants?.map(p => p.name).join(', ');
    return name?.toLowerCase().includes(searchQuery.toLowerCase());
  });

  // Login Screen
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 p-4" dir="rtl">
        <Card className="w-full max-w-md shadow-lg border-0 animate-slide-up">
          <CardHeader className="text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary mx-auto mb-4">
              <Shield className="w-8 h-8 text-primary-foreground" />
            </div>
            <CardTitle className="text-2xl font-tajawal">لوحة التحكم</CardTitle>
            <CardDescription className="font-almarai">أدخل كلمة مرور المدير للمتابعة</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="admin-password" className="font-almarai">كلمة المرور</Label>
                <div className="relative">
                  <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pe-10 ps-10"
                    required
                    data-testid="admin-password-input"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute left-1 top-1/2 -translate-y-1/2 h-8 w-8"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </Button>
                </div>
              </div>
              <Button
                type="submit"
                className="w-full rounded-full font-almarai"
                disabled={loading}
                data-testid="admin-login-btn"
              >
                {loading ? 'جاري التحميل...' : 'دخول'}
              </Button>
            </form>
            <Button
              variant="link"
              onClick={() => navigate('/')}
              className="w-full mt-4 text-muted-foreground font-almarai"
            >
              العودة لصفحة تسجيل الدخول
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Admin Dashboard
  return (
    <div className="min-h-screen bg-background" dir="rtl">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-card border-b border-border">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center">
              <Shield className="w-5 h-5 text-primary-foreground" />
            </div>
            <h1 className="text-xl font-tajawal font-bold">لوحة تحكم تواصل</h1>
          </div>
          <Button variant="ghost" onClick={handleLogout} data-testid="admin-logout-btn">
            <LogOut className="w-4 h-4 me-2" />
            خروج
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6">
        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <Card className="hover-lift">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                <Users className="w-6 h-6 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-tajawal font-bold">{stats.users}</p>
                <p className="text-sm text-muted-foreground font-almarai">مستخدم</p>
              </div>
            </CardContent>
          </Card>
          <Card className="hover-lift">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
                <MessageCircle className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <p className="text-2xl font-tajawal font-bold">{stats.conversations}</p>
                <p className="text-sm text-muted-foreground font-almarai">محادثة</p>
              </div>
            </CardContent>
          </Card>
          <Card className="hover-lift">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
                <BarChart3 className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <p className="text-2xl font-tajawal font-bold">{stats.messages}</p>
                <p className="text-sm text-muted-foreground font-almarai">رسالة</p>
              </div>
            </CardContent>
          </Card>
          <Card className="hover-lift">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-purple-100 flex items-center justify-center">
                <Users className="w-6 h-6 text-purple-600" />
              </div>
              <div>
                <p className="text-2xl font-tajawal font-bold">{stats.groups}</p>
                <p className="text-sm text-muted-foreground font-almarai">مجموعة</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Search */}
        <div className="mb-6">
          <div className="relative max-w-md">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="بحث عن مستخدم أو محادثة..."
              className="pe-10"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              data-testid="admin-search-input"
            />
          </div>
        </div>

        {/* Tabs */}
        <Tabs defaultValue="users" className="space-y-6">
          <TabsList>
            <TabsTrigger value="users" data-testid="users-tab">
              <Users className="w-4 h-4 me-2" />
              المستخدمون
            </TabsTrigger>
            <TabsTrigger value="conversations" data-testid="conversations-tab">
              <MessageCircle className="w-4 h-4 me-2" />
              المحادثات
            </TabsTrigger>
            <TabsTrigger value="ai" data-testid="ai-tab">
              <Bot className="w-4 h-4 me-2" />
              المساعد الذكي
            </TabsTrigger>
          </TabsList>

          {/* Users Tab */}
          <TabsContent value="users">
            <Card>
              <CardHeader>
                <CardTitle className="font-tajawal">قائمة المستخدمين</CardTitle>
                <CardDescription className="font-almarai">
                  إدارة جميع المستخدمين المسجلين في النظام
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b">
                        <th className="text-right p-3 font-almarai font-medium text-muted-foreground">المستخدم</th>
                        <th className="text-right p-3 font-almarai font-medium text-muted-foreground">البريد</th>
                        <th className="text-right p-3 font-almarai font-medium text-muted-foreground">السيرة</th>
                        <th className="text-right p-3 font-almarai font-medium text-muted-foreground">الحالة</th>
                        <th className="text-right p-3 font-almarai font-medium text-muted-foreground">إجراءات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.map((u) => (
                        <tr key={u.id} className="border-b hover:bg-muted/50" data-testid={`user-row-${u.id}`}>
                          <td className="p-3">
                            <div className="flex items-center gap-3">
                              <Avatar>
                                <AvatarImage src={u.avatar ? `${process.env.REACT_APP_BACKEND_URL}${u.avatar}` : ''} />
                                <AvatarFallback className="bg-primary/20 text-primary">
                                  {u.name?.charAt(0)}
                                </AvatarFallback>
                              </Avatar>
                              {editingUser === u.id ? (
                                <Input
                                  value={editUserData.name || u.name}
                                  onChange={(e) => setEditUserData({ ...editUserData, name: e.target.value })}
                                  className="w-32"
                                />
                              ) : (
                                <span className="font-almarai">{u.name}</span>
                              )}
                            </div>
                          </td>
                          <td className="p-3 font-almarai text-sm" dir="ltr">{u.email}</td>
                          <td className="p-3 font-almarai text-sm text-muted-foreground max-w-xs truncate">
                            {u.bio || '-'}
                          </td>
                          <td className="p-3">
                            <Switch
                              checked={u.is_active}
                              onCheckedChange={() => toggleUserStatus(u.id, u.is_active)}
                              data-testid={`user-status-${u.id}`}
                            />
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-2">
                              {editingUser === u.id ? (
                                <>
                                  <Button size="sm" onClick={updateUser}>حفظ</Button>
                                  <Button size="sm" variant="ghost" onClick={() => setEditingUser(null)}>
                                    <X className="w-4 h-4" />
                                  </Button>
                                </>
                              ) : (
                                <>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    onClick={() => {
                                      setEditingUser(u.id);
                                      setEditUserData({ name: u.name, bio: u.bio });
                                    }}
                                    data-testid={`edit-user-${u.id}`}
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="text-destructive"
                                    onClick={() => deleteUser(u.id)}
                                    data-testid={`delete-user-${u.id}`}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Conversations Tab */}
          <TabsContent value="conversations">
            <div className="grid md:grid-cols-2 gap-6">
              {/* Conversations List */}
              <Card>
                <CardHeader>
                  <CardTitle className="font-tajawal">المحادثات</CardTitle>
                  <CardDescription className="font-almarai">
                    اختر محادثة لعرض الرسائل
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-96">
                    <div className="space-y-2">
                      {filteredConversations.map((conv) => (
                        <div
                          key={conv.id}
                          onClick={() => fetchConversationMessages(conv.id)}
                          className={`p-3 rounded-lg cursor-pointer transition-colors ${
                            selectedConv === conv.id
                              ? 'bg-primary/10 border border-primary/20'
                              : 'hover:bg-muted'
                          }`}
                          data-testid={`admin-conv-${conv.id}`}
                        >
                          <div className="flex items-center gap-3">
                            <Avatar>
                              <AvatarImage src={conv.is_group ? conv.group_avatar : conv.participants?.[0]?.avatar} />
                              <AvatarFallback className="bg-primary/20 text-primary">
                                {conv.is_group ? <Users className="w-4 h-4" /> : conv.participants?.[0]?.name?.charAt(0)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1 min-w-0">
                              <p className="font-almarai font-medium truncate">
                                {conv.is_group ? conv.group_name : conv.participants?.map(p => p.name).join(' و ')}
                              </p>
                              <p className="text-sm text-muted-foreground">
                                {conv.message_count} رسالة
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>

              {/* Messages */}
              <Card>
                <CardHeader>
                  <CardTitle className="font-tajawal">الرسائل</CardTitle>
                  <CardDescription className="font-almarai">
                    {selectedConv ? 'رسائل المحادثة المختارة' : 'اختر محادثة لعرض الرسائل'}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-96">
                    {messages.length > 0 ? (
                      <div className="space-y-3">
                        {messages.map((msg) => (
                          <div
                            key={msg.id}
                            className="p-3 rounded-lg bg-muted/50 group"
                            data-testid={`admin-msg-${msg.id}`}
                          >
                            <div className="flex items-start justify-between">
                              <div className="flex-1">
                                <p className="text-sm font-medium text-primary">{msg.sender_name}</p>
                                
                                {/* Message Content */}
                                {msg.message_type === 'text' && (
                                  <p className={`font-almarai mt-1 ${msg.is_deleted ? 'text-muted-foreground italic' : ''}`}>
                                    {msg.content}
                                  </p>
                                )}
                                {msg.message_type === 'image' && (
                                  <div className="mt-2">
                                    <img
                                      src={`${process.env.REACT_APP_BACKEND_URL}${msg.file_url}`}
                                      alt="صورة"
                                      className="max-w-[200px] rounded-lg"
                                    />
                                  </div>
                                )}
                                {msg.message_type === 'voice' && (
                                  <div className="flex items-center gap-2 mt-2">
                                    <Button
                                      size="icon"
                                      variant="outline"
                                      className="h-8 w-8"
                                      onClick={() => toggleAudio(msg.file_url)}
                                    >
                                      {playingAudio === msg.file_url ? (
                                        <Pause className="w-4 h-4" />
                                      ) : (
                                        <Play className="w-4 h-4" />
                                      )}
                                    </Button>
                                    <span className="text-sm text-muted-foreground">رسالة صوتية</span>
                                  </div>
                                )}
                                {msg.message_type === 'file' && (
                                  <a
                                    href={`${process.env.REACT_APP_BACKEND_URL}${msg.file_url}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-2 mt-2 text-primary hover:underline"
                                  >
                                    <FileText className="w-4 h-4" />
                                    <span>{msg.content}</span>
                                  </a>
                                )}
                                
                                <p className="text-xs text-muted-foreground mt-2">
                                  {new Date(msg.created_at).toLocaleString('ar-SA')}
                                </p>
                              </div>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="opacity-0 group-hover:opacity-100 text-destructive"
                                onClick={() => deleteMessage(msg.id)}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center justify-center h-full text-muted-foreground">
                        <p className="font-almarai">لا توجد رسائل</p>
                      </div>
                    )}
                  </ScrollArea>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* AI Settings Tab */}
          <TabsContent value="ai">
            <div className="grid md:grid-cols-2 gap-6">
              {/* AI Settings */}
              <Card>
                <CardHeader>
                  <CardTitle className="font-tajawal flex items-center gap-2">
                    <Sparkles className="w-5 h-5" />
                    إعدادات المساعد الذكي
                  </CardTitle>
                  <CardDescription className="font-almarai">
                    تحكم في اسم المساعد ورسالة الترحيب
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* AI Avatar */}
                  <div className="space-y-2">
                    <Label className="font-almarai">صورة المساعد</Label>
                    <div className="flex items-center gap-4">
                      <div className="relative">
                        {aiSettings.avatar ? (
                          <img 
                            src={`${process.env.REACT_APP_BACKEND_URL}${aiSettings.avatar}`}
                            alt="صورة المساعد"
                            className="w-20 h-20 rounded-full object-cover border-2 border-primary/20"
                          />
                        ) : (
                          <div className="w-20 h-20 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center">
                            <Bot className="w-10 h-10 text-white" />
                          </div>
                        )}
                        <input
                          type="file"
                          ref={aiAvatarInputRef}
                          className="hidden"
                          accept="image/*"
                          onChange={handleAIAvatarUpload}
                        />
                      </div>
                      <div className="flex flex-col gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => aiAvatarInputRef.current?.click()}
                          disabled={uploadingAvatar}
                          data-testid="upload-ai-avatar-btn"
                        >
                          {uploadingAvatar ? 'جاري الرفع...' : 'تغيير الصورة'}
                        </Button>
                        {aiSettings.avatar && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive"
                            onClick={async () => {
                              try {
                                await axios.put(`${API}/admin/ai/settings`, { avatar: '' });
                                setAiSettings(prev => ({...prev, avatar: ''}));
                                toast.success('تم إزالة الصورة');
                              } catch (error) {
                                toast.error('فشل إزالة الصورة');
                              }
                            }}
                          >
                            إزالة الصورة
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="font-almarai">اسم المساعد</Label>
                    <Input
                      value={aiSettings.name || ''}
                      onChange={(e) => setAiSettings({...aiSettings, name: e.target.value})}
                      placeholder="مساعد خلودة المز"
                      data-testid="ai-name-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-almarai">العبارة تحت الاسم</Label>
                    <Input
                      value={aiSettings.subtitle || ''}
                      onChange={(e) => setAiSettings({...aiSettings, subtitle: e.target.value})}
                      placeholder="تحدث مع الذكاء الاصطناعي"
                      data-testid="ai-subtitle-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-almarai">رسالة الترحيب</Label>
                    <Input
                      value={aiSettings.welcome_message || ''}
                      onChange={(e) => setAiSettings({...aiSettings, welcome_message: e.target.value})}
                      placeholder="معك مساعد خلودة المز"
                      data-testid="ai-welcome-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-almarai">تعليمات المساعد (System Prompt)</Label>
                    <Textarea
                      value={aiSettings.system_prompt || ''}
                      onChange={(e) => setAiSettings({...aiSettings, system_prompt: e.target.value})}
                      placeholder="أنت مساعد ذكي ودود..."
                      rows={5}
                      data-testid="ai-prompt-input"
                    />
                  </div>
                  <Button 
                    className="w-full" 
                    onClick={saveAISettings}
                    disabled={savingAI}
                    data-testid="save-ai-settings-btn"
                  >
                    <Save className="w-4 h-4 me-2" />
                    {savingAI ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
                  </Button>
                </CardContent>
              </Card>


              {/* AI Conversations */}
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="font-tajawal flex items-center gap-2">
                        <MessageCircle className="w-5 h-5" />
                        محادثات المستخدمين مع AI
                      </CardTitle>
                      <CardDescription className="font-almarai">
                        عرض جميع محادثات المستخدمين مع المساعد الذكي
                      </CardDescription>
                    </div>
                    {aiConversations.length > 0 && (
                      <Button 
                        variant="destructive" 
                        size="sm"
                        onClick={clearAllAIConversations}
                      >
                        <Trash2 className="w-4 h-4 me-1" />
                        حذف الكل
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-96">
                    {aiConversations.length > 0 ? (
                      <div className="space-y-3">
                        {aiConversations.map((conv) => (
                          <div
                            key={conv.id}
                            className="p-4 rounded-lg bg-muted/50 group"
                            data-testid={`ai-conv-${conv.id}`}
                          >
                            <div className="flex items-start justify-between mb-2">
                              <div className="flex items-center gap-2">
                                <Avatar className="w-8 h-8">
                                  <AvatarFallback className="bg-primary/20 text-primary text-xs">
                                    {conv.user_name?.charAt(0)}
                                  </AvatarFallback>
                                </Avatar>
                                <div>
                                  <p className="font-almarai font-medium text-sm">{conv.user_name}</p>
                                  <p className="text-xs text-muted-foreground">
                                    {new Date(conv.created_at).toLocaleString('ar-SA')}
                                  </p>
                                </div>
                              </div>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="opacity-0 group-hover:opacity-100 text-destructive h-8 w-8"
                                onClick={() => deleteAIConversation(conv.id)}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                            
                            {/* User Message */}
                            <div className="bg-primary/10 rounded-lg p-3 mb-2">
                              <p className="text-xs text-primary font-medium mb-1">المستخدم:</p>
                              <p className="font-almarai text-sm">{conv.user_message}</p>
                            </div>
                            
                            {/* AI Response */}
                            <div className="bg-secondary rounded-lg p-3">
                              <p className="text-xs text-muted-foreground font-medium mb-1 flex items-center gap-1">
                                <Bot className="w-3 h-3" />
                                رد المساعد:
                              </p>
                              <p className="font-almarai text-sm">{conv.ai_response}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center justify-center h-full text-muted-foreground py-8">
                        <div className="text-center">
                          <Bot className="w-12 h-12 mx-auto mb-2 opacity-50" />
                          <p className="font-almarai">لا توجد محادثات بعد</p>
                        </div>
                      </div>
                    )}
                  </ScrollArea>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </main>

      {/* Hidden audio element */}
      <audio ref={audioRef} onEnded={() => setPlayingAudio(null)} />
    </div>
  );
};

export default AdminPage;
