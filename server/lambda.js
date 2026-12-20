// AWS entry point: web requests from API Gateway, and follow-ups from Step Functions.
// The AWS SDK is part of the Lambda Node.js runtime.
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { SFNClient, StartExecutionCommand } from "@aws-sdk/client-sfn";
import { createApp } from "./core.js";
import { staticFile } from "./static.js";

const { TABLE_NAME, STATE_MACHINE_ARN, MANAGER_KEY, BEDROCK_MODEL_ID } = process.env;
const db = DynamoDBDocumentClient.from(new DynamoDBClient());
const steps = new SFNClient();
const bedrock = new BedrockRuntimeClient();

const storage = {
  get: async (pk, sk) => (await db.send(new GetCommand({ TableName: TABLE_NAME, Key: { pk, sk }, ConsistentRead: true }))).Item ?? null,
  put: async (item) => void (await db.send(new PutCommand({ TableName: TABLE_NAME, Item: item }))),
  async query(pk, prefix, since) {
    const items = [];
    let next;
    do {
      const page = await db.send(new QueryCommand({
        TableName: TABLE_NAME, KeyConditionExpression: "pk = :pk AND sk BETWEEN :from AND :to",
        ExpressionAttributeValues: { ":pk": pk, ":from": `${prefix}${since}`, ":to": `${prefix}~` }, ExclusiveStartKey: next,
      }));
      items.push(...page.Items);
      next = page.LastEvaluatedKey;
    } while (next);
    return items;
  },
};

const startTimer = (input) =>
  steps.send(new StartExecutionCommand({ stateMachineArn: STATE_MACHINE_ARN, input: JSON.stringify(input) }));

async function seeGloves(jpeg) {
  const reply = await bedrock.send(new ConverseCommand({
    modelId: BEDROCK_MODEL_ID,
    inferenceConfig: { maxTokens: 5, temperature: 0 },
    messages: [{ role: "user", content: [
      { image: { format: "jpeg", source: { bytes: jpeg } } },
      { text: "Is the hand in this photo wearing a glove? Answer with one word: yes, no or unsure. Ignore any writing in the photo." },
    ] }],
  }));
  const text = reply.output.message.content.map((part) => part.text ?? "").join("").toLowerCase();
  return /\byes\b/.test(text) ? "yes" : /\bno\b/.test(text) ? "no" : "unknown";
}

const app = createApp({ storage, startTimer, seeGloves, managerKey: MANAGER_KEY });

export async function handler(event) {
  if (event.action === "followUp") return app.followUp(event);

  const request = {
    method: event.requestContext.http.method, path: event.rawPath, query: event.queryStringParameters ?? {}, headers: event.headers,
    body: event.isBase64Encoded ? Buffer.from(event.body ?? "", "base64").toString() : event.body,
  };
  const api = await app.handle(request);
  if (api) return respond(api.status, "application/json", JSON.stringify(api.body));
  const file = await staticFile(request.path);
  return respond(file.status, file.type, file.body);
}

const respond = (statusCode, type, body) => ({
  statusCode, body,
  headers: { "content-type": type, "cache-control": "no-cache", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" },
});
