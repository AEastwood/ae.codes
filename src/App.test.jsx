import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from './App';

vi.mock('./world/World', () => ({
    default: () => <div data-testid="world" />
}));

describe('App', () => {
    it('is the room', () => {
        render(<App />);
        expect(screen.getByTestId('world')).toBeInTheDocument();
    });
});
