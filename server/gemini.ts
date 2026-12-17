
import { GoogleGenAI } from "@google/genai";

export interface Field {
  id: string;
  name: string;
  type: string;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  isNotNull: boolean;
  isUnique: boolean;
  defaultValue: string | null;
  references?: {
    table: string;
    field: string;
  };
}

export interface Entity {
  id: string;
  name: string;
  fields: Field[];
  position: { x: number; y: number };
}

export interface Relationship {
  id: string;
  sourceEntityId: string;
  sourceFieldId: string;
  targetEntityId: string;
  targetFieldId: string;
  type: string;
}

export interface DatabaseSchema {
  entities: Entity[];
  relationships: Relationship[];
}

export class GeminiService {
  private ai: GoogleGenAI;

  constructor() {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not configured");
    }

    this.ai = new GoogleGenAI({ apiKey });
  }

  async validateApiKey(): Promise<boolean> {
    try {
      await this.ai.models.generateContent({
        model: "gemini-3.8-flash",
        contents: "Reply with OK.",
        config: { maxOutputTokens: 10 }
      });
      return true;
    } catch (error) {
      console.error("Gemini validation failed:", error);
      return false;
    }
  }

  async generateDatabaseSchema(
    prompt: string,
    dbType: string = "mysql"
  ): Promise<{ schema: DatabaseSchema; sqlCode: string }> {
    try {
      const systemPrompt = `
You are an expert database architect.

Generate a complete relational database schema.

Return ONLY valid JSON in this structure:

{
  "schema": {
    "entities": [
      {
        "id": "entity-1",
        "name": "users",
        "fields": [
          {
            "id": "field-1-1",
            "name": "id",
            "type": "INT",
            "isPrimaryKey": true,
            "isForeignKey": false,
            "isNotNull": true,
            "isUnique": true,
            "defaultValue": null
          }
        ],
        "position": { "x": 100, "y": 100 }
      }
    ],
    "relationships": []
  },
  "sqlCode": "CREATE TABLE..."
}

Requirements:
- Generate appropriate tables and fields.
- Assign unique entity and field IDs.
- Detect valid foreign-key relationships.
- Generate valid ${dbType} SQL.
- Include CREATE TABLE statements.
- Use reasonable entity positions between 100 and 800.
- Return raw JSON without Markdown.
`;

      const response = await this.ai.models.generateContent({
        model: "gemini-3.8-flash",
        contents: `${systemPrompt}\n\nUser requirement:\n${prompt}`,
        config: {
          responseMimeType: "application/json",
          temperature: 0.2,maxOutputTokens: 16384
          
        }
      });

      const content = response.text;

      if (!content) {
        throw new Error("Empty response from Gemini");
      }

      const result = JSON.parse(content);

      if (
        !result.schema ||
        !Array.isArray(result.schema.entities) ||
        !Array.isArray(result.schema.relationships) ||
        typeof result.sqlCode !== "string"
      ) {
        throw new Error("Invalid schema response from Gemini");
      }

      return {
        schema: result.schema as DatabaseSchema,
        sqlCode: result.sqlCode
      };

    } catch (error) {
      console.error("Gemini schema generation failed:", error);
      throw new Error(
        `Failed to generate database schema: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  }
}

export default GeminiService;
