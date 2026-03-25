export type Company = {
  id: string;
  name: string;
  parentId: string | null;
  isParent: boolean;
  isDeleted: boolean;
  deletedAt: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
};
