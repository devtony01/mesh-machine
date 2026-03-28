type MailpitMessageSummary = {
  ID: string;
  Subject: string;
  From: {
    Name: string;
    Address: string;
  };
  To: Array<{ Name: string; Address: string }>;
  Created: string;
};

type MailpitMessageListResponse = {
  total: number;
  count: number;
  messages: MailpitMessageSummary[];
};

type MailpitMessage = {
  ID: string;
  Subject: string;
  From: {
    Name: string;
    Address: string;
  };
  To: Array<{ Name: string; Address: string }>;
  Text: string;
  HTML: string;
};

const baseUrl = process.env.MAILPIT_API_URL ?? 'http://mailpit:8025';

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(`${baseUrl}${path}`, init);
  if (!response.ok) {
    throw new Error(`Mailpit request failed: ${response.status}`);
  }
  return response.json() as Promise<T>;
};

export const listMessages = async (): Promise<MailpitMessageListResponse> => {
  return request<MailpitMessageListResponse>('/api/v1/messages');
};

export const getMessage = async (id: string): Promise<MailpitMessage> => {
  return request<MailpitMessage>(`/api/v1/message/${id}`);
};

export const deleteAllMessages = async (): Promise<void> => {
  await request('/api/v1/messages', { method: 'DELETE' });
};
