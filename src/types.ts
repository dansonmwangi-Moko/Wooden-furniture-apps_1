export interface InventoryItem {
  description: string;
  subCategory: string;
  partNo: string;
  productCategory: string;
  processStage: string;
  uom: string;
}

export interface AuditedItem extends InventoryItem {
  count: number | null;
  verified: boolean;
  notes?: string;
  updatedAt?: string;
}

export interface ClerkSession {
  clerkName: string;
  locationId: string;
  countDate: string;
}

export interface HistoricCount {
  id: string;
  clerkName: string;
  locationId: string;
  countDate: string;
  timestamp: string;
  totalItemsCounted: number; // number of products with count > 0 or verified
  totalPieces: number; // sum of count values
  items: AuditedItem[];
  notes?: string;
}

// Wizard Step structure
export interface WizardStep {
  title: string;
  description: string;
  badge: string;
}
