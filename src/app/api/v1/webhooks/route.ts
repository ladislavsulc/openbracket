import { randomBytes } from "node:crypto";
import { editHash } from "@/lib/studio/access";
import { z } from "zod";
import { createWebhook, listWebhooks } from "@/db/repository";
import {
  WEBHOOK_EVENTS,
  WEBHOOK_SIGNATURE_HEADER,
  apiError,
  apiJson,
  checkWebhookUrl,
  getWebhookSecret,
  internalErrorResponse,
  optionsResponse,
  parseJsonBody,
  redactWebhookUrl,
  validationErrorResponse,
} from "@/lib/integrations/external-sync";
import { GAME_SLUGS } from "@/lib/types";

const registerBodySchema = z
  .object({
    url: z.string().trim().url().max(2048),
    events: z.array(z.enum(WEBHOOK_EVENTS)).min(1).max(10),
    gameFilter: z.enum(GAME_SLUGS).nullable().optional(),
  })
  .strict();

export async function GET() {
  try {
    const webhooks = await listWebhooks();
    return apiJson({
      count: webhooks.length,
      webhooks: webhooks.map((webhook) => ({
        ...webhook,
        url: redactWebhookUrl(webhook.url),
      })),
    });
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = registerBodySchema.safeParse(body.data);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  const urlCheck = checkWebhookUrl(parsed.data.url);
  if (!urlCheck.ok) {
    return apiError(400, "invalid_webhook_url", urlCheck.reason ?? "Invalid webhook URL.");
  }

  try {
    const managementKey = randomBytes(32).toString("hex");
    const webhook = await createWebhook({
      url: parsed.data.url,
      events: parsed.data.events,
      gameFilter: parsed.data.gameFilter ?? null,
    },editHash(managementKey));
    if (!webhook) return apiError(409,"subscription_limit","The webhook delivery limit has been reached. Use the calendar or results feed instead.");
    return apiJson(
      {
        webhook, managementKey,
        signatureHeader: WEBHOOK_SIGNATURE_HEADER,
        signatureEnabled: Boolean(getWebhookSecret()),
      },
      { status: 201 }
    );
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function OPTIONS() {
  return optionsResponse("GET, POST, OPTIONS");
}
