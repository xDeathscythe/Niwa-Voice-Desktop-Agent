import { GoogleGenerativeAI } from '@google/generative-ai';
import { desktopCapturer } from 'electron';

export class VisionService {
    private genAI: GoogleGenerativeAI;
    private model: any;

    constructor(apiKey: string, modelName: string) {
        this.genAI = new GoogleGenerativeAI(apiKey);
        this.model = this.genAI.getGenerativeModel({ model: modelName });
    }

    public async analyzeScreenAndFindInput(): Promise<{ x: number, y: number } | null> {
        try {
            const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1920, height: 1080 } });
            const primarySource = sources[0];
            const imageBase64 = primarySource.thumbnail.toDataURL().split(',')[1];

            const prompt = `
                Analyze this screenshot. I want to click on the main input field or search bar relevant to the current context.
                If it's a browser, find the search bar or the main text input on the page.
                If it's a code editor, find the cursor position or main editor area.
                Return ONLY a JSON object with "x" and "y" coordinates of the center of that field.
                Example: { "x": 500, "y": 300 }
            `;

            const result = await this.model.generateContent([
                prompt,
                {
                    inlineData: {
                        data: imageBase64,
                        mimeType: "image/png"
                    }
                }
            ]);

            const response = await result.response;
            const text = response.text();

            const jsonMatch = text.match(/\{.*?\}/s);
            if (jsonMatch) {
                return JSON.parse(jsonMatch[0]);
            }

            return null;
        } catch (error: any) {
            console.error('Vision Service Error:', error);
            throw new Error(`Vision Service Error: ${error.message}`);
        }
    }
}
