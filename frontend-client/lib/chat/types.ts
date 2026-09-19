export interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

export interface ChatPart {
  itemId: string;
  name: string;
  nameAr: string | null;
  price: number;
  inStock: boolean;
  image: string | null;
  category: string | null;
}

export interface ChatAction {
  type: 'add_to_cart';
  itemId: string;
  price: number;
  quantity: number;
}

export interface ChatResponse {
  reply: string;
  parts: ChatPart[];
  actions: ChatAction[];
  conversationId: string;
}
