export interface Announcement {
  id: number; buildingId: number; createdByUserId: number; title: string; description: string; message: string;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'; status: 'PUBLISHED' | 'ARCHIVED'; createdAt: string;
}

export interface AppNotification { id: number; userId: number; title: string; content: string; status: 'READ' | 'UNREAD'; createdAt: string; }
