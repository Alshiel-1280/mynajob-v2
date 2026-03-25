import { z } from "zod";

export const userInitBodySchema = z.object({
  name: z.string().min(1, "名前は必須です").max(200),
});

export type UserInitBody = z.infer<typeof userInitBodySchema>;
