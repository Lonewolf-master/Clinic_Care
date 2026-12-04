import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from './App.jsx';

describe('App', () => {
  it('renders the Clinic Care heading and status copy', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /Clinic Care/i })).toBeInTheDocument();
    expect(
      screen.getByText(/Frontend environment ready with React, Vite, and Tailwind CSS\./i)
    ).toBeInTheDocument();
  });
});
