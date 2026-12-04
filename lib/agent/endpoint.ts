// Frame for the Q3 inference endpoint. Not mounted on a route.
// It does not run a model and it does not buy a machine. The body is
// whatever a serving computer already returned. A request alone answers nothing.

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

export type ChatRequest = {
  model: string;
  messages: ChatMessage[];
};

export type ServingReceipt = {
  callId: string;
  rigServing: boolean;
  content: string;
};

export type ChatCompletion = {
  id: string;
  object: 'chat.completion';
  choices: { index: number; message: { role: 'assistant'; content: string } }[];
};

export function completion(request: ChatRequest, receipt: ServingReceipt | null): ChatCompletion {
  if (request.model.length === 0 || request.messages.length === 0) {
    throw new Error('Empty request');
  }
  if (receipt == null || !receipt.rigServing || receipt.content.length === 0) {
    throw new Error('A call is answered only once a computer is serving');
  }
  return {
    id: `call-${receipt.callId}`,
    object: 'chat.completion',
    choices: [{ index: 0, message: { role: 'assistant', content: receipt.content } }],
  };
}
