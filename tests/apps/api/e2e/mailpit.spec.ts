import { deleteAllMessages, listMessages, getMessage } from 'tests/helpers/mailpit.client';
import { sendTestEmail } from 'tests/helpers/mailer';

describe('Mailpit e2e tests', () => {
  it('Given Mailpit is running, when sending a test email, then it is received', async () => {
    await deleteAllMessages();

    await sendTestEmail('qa@example.com', 'Ship Test Email', '<p>Hello from tests</p>');

    const messages = await listMessages();
    expect(messages.count).toBeGreaterThan(0);

    const message = await getMessage(messages.messages[0].ID);
    expect(message.Subject).toBe('Ship Test Email');
  });
});
