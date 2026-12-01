export interface Post {
  id: number; title: string; content: string; residentId: number; buildingId: number; authorName: string;
  unitNumber: number | null; authorRole: 'ADMIN' | 'RESIDENT'; imageUrl: string | null; createdAt: string; mine: boolean; likes: number; likedByMe: boolean;
}
