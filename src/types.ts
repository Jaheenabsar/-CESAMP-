export type Role = 'admin' | 'faculty' | 'organizer' | 'participant' | 'judge';

export interface User {
  id: number;
  fullName: string;
  email: string;
  role: Role;
  department: string;
  phone: string;
  isApproved: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface Category {
  id: number;
  name: string;
  icon: string;
  color: string;
  description: string;
}

export interface CampusEvent {
  id: number;
  title: string;
  slug: string;
  description: string;
  categoryId: number;
  categoryName?: string;
  categoryColor?: string;
  eventType: string;
  organizerId: number;
  organizerName?: string;
  facultyId: number | null;
  venue: string;
  eventDate: string;
  eventTime: string;
  maxParticipants: number;
  teamEvent: boolean;
  fees: number;
  rules: string;
  prizes: string;
  image: string;
  status: 'pending' | 'active' | 'completed' | 'cancelled';
  isFeatured: boolean;
  regCount?: number;
  assignedJudges?: string[];
}

export interface Registration {
  id: number;
  eventId: number;
  participantId: number;
  teamName: string | null;
  regNumber: string;
  status: 'pending' | 'approved' | 'rejected' | 'waitlist' | 'cancelled';
  paymentStatus: 'free' | 'paid' | 'pending';
  paymentAmount: number;
  paymentRef: string | null;
  registeredAt: string;
  eventTitle?: string;
  eventDate?: string;
  eventTime?: string;
  venue?: string;
  participantName?: string;
  participantEmail?: string;
  department?: string;
  checkedIn?: boolean;
}

export interface NotificationItem {
  id: number;
  userId: number;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  isRead: boolean;
  createdAt: string;
}

export interface FeedbackItem {
  id: number;
  eventId: number;
  participantId: number;
  authorName: string;
  rating: number;
  comments: string;
  createdAt: string;
}

export interface ResultItem {
  id: number;
  eventId: number;
  participantId: number;
  registrationId: number;
  eventTitle?: string;
  rank: number;
  score: number;
  remarks: string;
  createdAt: string;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  message: string;
  targetRole: string;
  createdAt: string;
}
