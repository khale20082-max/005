import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '../components/ui/avatar';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Switch } from '../components/ui/switch';
import { toast } from 'sonner';
import { ArrowRight, Camera, User, Mail, Phone, FileText, Shield, Save } from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const ProfilePage = () => {
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  const fileInputRef = useRef(null);
  const [loading, setLoading] = useState(false);
  
  const [formData, setFormData] = useState({
    name: user?.name || '',
    bio: user?.bio || '',
    phone: user?.phone || '',
    avatar: user?.avatar || '',
    privacy_settings: user?.privacy_settings || { show_email: true, show_phone: false }
  });

  const handleAvatarUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const formDataUpload = new FormData();
    formDataUpload.append('file', file);

    try {
      const response = await axios.post(`${API}/upload`, formDataUpload, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setFormData({ ...formData, avatar: response.data.file_url });
      toast.success('تم رفع الصورة بنجاح');
    } catch (error) {
      toast.error('فشل رفع الصورة');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await axios.put(`${API}/users/${user.id}`, formData);
      updateUser(response.data);
      toast.success('تم تحديث الملف الشخصي بنجاح');
    } catch (error) {
      toast.error('فشل تحديث الملف الشخصي');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background p-4 md:p-8" dir="rtl">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate('/chat')}
            data-testid="back-btn"
          >
            <ArrowRight className="w-5 h-5" />
          </Button>
          <h1 className="text-2xl font-tajawal font-bold">الملف الشخصي</h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Avatar Section */}
          <Card className="animate-fade-in">
            <CardHeader>
              <CardTitle className="font-tajawal flex items-center gap-2">
                <Camera className="w-5 h-5" />
                الصورة الشخصية
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-4">
              <div className="relative">
                <Avatar className="w-32 h-32">
                  <AvatarImage src={formData.avatar ? `${process.env.REACT_APP_BACKEND_URL}${formData.avatar}` : ''} />
                  <AvatarFallback className="bg-primary text-primary-foreground text-4xl">
                    {formData.name?.charAt(0) || <User />}
                  </AvatarFallback>
                </Avatar>
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                />
                <Button
                  type="button"
                  size="icon"
                  className="absolute bottom-0 left-0 rounded-full"
                  onClick={() => fileInputRef.current?.click()}
                  data-testid="upload-avatar-btn"
                >
                  <Camera className="w-4 h-4" />
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Personal Info */}
          <Card className="animate-fade-in" style={{ animationDelay: '0.1s' }}>
            <CardHeader>
              <CardTitle className="font-tajawal flex items-center gap-2">
                <User className="w-5 h-5" />
                المعلومات الشخصية
              </CardTitle>
              <CardDescription className="font-almarai">
                قم بتعديل معلوماتك الأساسية
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name" className="font-almarai">الاسم</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  data-testid="name-input"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email" className="font-almarai flex items-center gap-2">
                  <Mail className="w-4 h-4" />
                  البريد الإلكتروني
                </Label>
                <Input
                  id="email"
                  value={user?.email}
                  disabled
                  className="bg-muted"
                  dir="ltr"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone" className="font-almarai flex items-center gap-2">
                  <Phone className="w-4 h-4" />
                  رقم الهاتف
                </Label>
                <Input
                  id="phone"
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="+966 5XX XXX XXXX"
                  dir="ltr"
                  data-testid="phone-input"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bio" className="font-almarai flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  نبذة عنك
                </Label>
                <Textarea
                  id="bio"
                  value={formData.bio}
                  onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                  placeholder="اكتب نبذة قصيرة عنك..."
                  rows={3}
                  data-testid="bio-input"
                />
              </div>
            </CardContent>
          </Card>

          {/* Privacy Settings */}
          <Card className="animate-fade-in" style={{ animationDelay: '0.2s' }}>
            <CardHeader>
              <CardTitle className="font-tajawal flex items-center gap-2">
                <Shield className="w-5 h-5" />
                إعدادات الخصوصية
              </CardTitle>
              <CardDescription className="font-almarai">
                تحكم في ما يراه الآخرون
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <Label htmlFor="show-email" className="font-almarai">إظهار البريد الإلكتروني</Label>
                <Switch
                  id="show-email"
                  checked={formData.privacy_settings?.show_email}
                  onCheckedChange={(checked) => setFormData({
                    ...formData,
                    privacy_settings: { ...formData.privacy_settings, show_email: checked }
                  })}
                  data-testid="show-email-switch"
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="show-phone" className="font-almarai">إظهار رقم الهاتف</Label>
                <Switch
                  id="show-phone"
                  checked={formData.privacy_settings?.show_phone}
                  onCheckedChange={(checked) => setFormData({
                    ...formData,
                    privacy_settings: { ...formData.privacy_settings, show_phone: checked }
                  })}
                  data-testid="show-phone-switch"
                />
              </div>
            </CardContent>
          </Card>

          {/* Submit Button */}
          <Button
            type="submit"
            className="w-full rounded-full font-almarai"
            disabled={loading}
            data-testid="save-profile-btn"
          >
            <Save className="w-4 h-4 me-2" />
            {loading ? 'جاري الحفظ...' : 'حفظ التغييرات'}
          </Button>
        </form>
      </div>
    </div>
  );
};

export default ProfilePage;
