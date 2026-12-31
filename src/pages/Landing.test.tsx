import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Landing from './Landing';

const renderLanding = () =>
  render(
    <MemoryRouter>
      <Landing />
    </MemoryRouter>
  );

describe('Landing', () => {
  it('leads with the promise and sends every call to action to sign-in', () => {
    renderLanding();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Dari DP sampai lunas,\s*tanpa nagih.nagih/i);
    const signUps = screen.getAllByRole('link', { name: /gratis|mulai sekarang|buat invoice pertama/i });
    expect(signUps.length).toBeGreaterThanOrEqual(4);
    for (const link of signUps) expect(link).toHaveAttribute('href', '/login?daftar');
    expect(screen.getByRole('link', { name: 'Masuk' })).toHaveAttribute('href', '/login');
  });

  it('shows the reminder as the app writes it, with the remaining amount', () => {
    renderLanding();
    const fitur = document.getElementById('fitur')!;
    expect(within(fitur).getByText(/Halo Bu Rina/)).toHaveTextContent('Rp 6.250.000');
  });

  it('is honest about price and makes no claims of reviews or user counts', () => {
    renderLanding();
    expect(screen.getByText('Rp 0', { selector: '#harga p' })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/testimoni|ulasan|bintang 5|\d+\+? (bisnis|pengguna) (sudah|telah)/i);
  });

  it('tells one job in real December 2026 weekdays', () => {
    renderLanding();
    const days = Array.from(document.querySelectorAll('#cara-kerja ol li span.font-mono'), el => el.textContent);
    expect(days).toHaveLength(6);
    const names = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    for (const d of days) {
      const [name, date] = d!.split(', ');
      expect(names[new Date(2026, 11, parseInt(date)).getDay()]).toBe(name);
    }
  });

  it('has the anchors the top menu points to', () => {
    renderLanding();
    for (const id of ['cara-kerja', 'fitur', 'harga', 'tanya']) expect(document.getElementById(id)).not.toBeNull();
  });
});
