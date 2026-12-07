import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

// jsdom does not implement scrolling; the component scrolls on every message.
beforeAll(() => {
  Element.prototype.scrollTo = () => {};
});

function mockFetchOnce(impl) {
  global.fetch = jest.fn(impl);
}

function send(text) {
  const input = screen.getByLabelText(/message max/i);
  fireEvent.change(input, { target: { value: text } });
  fireEvent.submit(input.closest('form'));
}

afterEach(() => {
  jest.restoreAllMocks();
  window.sessionStorage.clear();
});

test('renders MAX branding', () => {
  render(<App />);
  expect(screen.getByText(/greetings human/i)).toBeInTheDocument();
  expect(screen.getAllByText('MAX').length).toBeGreaterThan(0);
});

test('posts to the Rasa REST webhook and renders every reply message', async () => {
  mockFetchOnce(() => Promise.resolve({
    ok: true,
    json: () => Promise.resolve([
      { recipient_id: 'x', text: 'First reply' },
      { recipient_id: 'x', image: 'https://example.com/cheer.jpg' },
      { recipient_id: 'x', text: 'Second reply' },
    ]),
  }));
  render(<App />);
  send('I am sad');

  expect(await screen.findByText('First reply')).toBeInTheDocument();
  expect(screen.getByText('Second reply')).toBeInTheDocument();
  expect(document.querySelector('img[src="https://example.com/cheer.jpg"]')).not.toBeNull();

  const [url, opts] = global.fetch.mock.calls[0];
  expect(url).toBe('http://localhost:5005/webhooks/rest/webhook');
  const body = JSON.parse(opts.body);
  expect(body.message).toBe('I am sad');
  expect(body.sender).toMatch(/^web-/); // per-visitor id, not a shared constant
});

test('shows a fallback message when the bot has no answer', async () => {
  mockFetchOnce(() => Promise.resolve({ ok: true, json: () => Promise.resolve([]) }));
  render(<App />);
  send('What is the capital of France?');
  expect(await screen.findByText(/query not recognized/i)).toBeInTheDocument();
});

test('degrades gracefully when the backend is down', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockFetchOnce(() => Promise.reject(new TypeError('Failed to fetch')));
  render(<App />);
  send('hello');
  expect(await screen.findByText(/I'm down or having technical difficulties/i)).toBeInTheDocument();
  const link = screen.getByRole('link', { name: /linkedin\.com\/in\/matthewgarypage/ });
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
});

test('turns addresses in bot replies into links', async () => {
  mockFetchOnce(() => Promise.resolve({
    ok: true,
    json: () => Promise.resolve([{ text: 'Reach Matt on LinkedIn: https://www.linkedin.com/in/matthewgarypage/' }]),
  }));
  render(<App />);
  send("What is Matt's email?");
  const link = await screen.findByRole('link', { name: 'https://www.linkedin.com/in/matthewgarypage/' });
  expect(link).toHaveAttribute('href', 'https://www.linkedin.com/in/matthewgarypage/');
});

test('degrades gracefully on HTTP errors (e.g. rate limited)', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockFetchOnce(() => Promise.resolve({ ok: false, status: 429, json: () => Promise.resolve({}) }));
  render(<App />);
  send('hello');
  expect(await screen.findByText(/technical difficulties/i)).toBeInTheDocument();
});

test('keeps the same sender id for a session', async () => {
  mockFetchOnce(() => Promise.resolve({ ok: true, json: () => Promise.resolve([{ text: 'ok' }]) }));
  render(<App />);
  send('hello');
  await screen.findByText('ok');
  send('hello again');
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));
  const s1 = JSON.parse(global.fetch.mock.calls[0][1].body).sender;
  const s2 = JSON.parse(global.fetch.mock.calls[1][1].body).sender;
  expect(s1).toBe(s2);
});
