import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SearchBar, { defaultRange } from './SearchBar.jsx';

vi.mock('react-i18next', async (orig) => ({ ...(await orig()), useTranslation: () => ({ t: (k, o) => (o?.value ? `${o.value} km` : k) }) }));

const base = { category: '', from: '', to: '', lat: '', radiusKm: '' };
// Local time, so the tests do not depend on the machine's time zone.
const NOW = new Date(2026, 10, 26, 12);
const DEF = { from: '2026-10-26', to: '2026-11-26' };
const freezeDate = () => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(NOW); };

const mkProps = () => ({ q: '', setQ: vi.fn(), set: vi.fn(), locate: vi.fn(), clearLocation: vi.fn(), clearAll: vi.fn() });
const setup = (f = base, q = '') => {
  const p = { ...mkProps(), q, f };
  render(<SearchBar {...p} />);
  return p;
};

afterEach(() => vi.useRealTimers());

describe('defaultRange', () => {
  it('goes from the same day last month to today', () => {
    expect(defaultRange(NOW)).toEqual(DEF);
  });
  it('clamps to the end of a shorter month', () => {
    expect(defaultRange(new Date(2026, 2, 31))).toEqual({ from: '2026-02-28', to: '2026-03-31' });
  });
  it('crosses the year boundary', () => {
    expect(defaultRange(new Date(2026, 0, 15))).toEqual({ from: '2025-12-15', to: '2026-01-15' });
  });
});

describe('SearchBar', () => {
  it('types into the search box and clears it', () => {
    const p = setup(base, 'keys');
    fireEvent.change(screen.getByLabelText('items.search'), { target: { value: 'wallet' } });
    expect(p.setQ).toHaveBeenCalledWith('wallet');
    fireEvent.click(screen.getByRole('button', { name: 'items.clear' }));
    expect(p.setQ).toHaveBeenCalledWith('');
  });

  describe('category', () => {
    it('is a dropdown that lists every category', () => {
      setup();
      const sel = screen.getByLabelText('items.category');
      expect(sel.tagName).toBe('SELECT');
      expect(sel.querySelector('option[value="wallet"]')).toBeTruthy();
    });
    it('sets the category when one is picked', () => {
      const p = setup();
      fireEvent.change(screen.getByLabelText('items.category'), { target: { value: 'wallet' } });
      expect(p.set).toHaveBeenCalledWith('category', 'wallet');
    });
    it('shows the chosen category and lets All categories reset it', () => {
      const p = setup({ ...base, category: 'keys' });
      expect(screen.getByLabelText('items.category').value).toBe('keys');
      fireEvent.change(screen.getByLabelText('items.category'), { target: { value: '' } });
      expect(p.set).toHaveBeenCalledWith('category', '');
    });
  });

  describe('dates', () => {
    it('shows From and To inputs in the bar, with no Any date button', () => {
      setup({ ...base, from: '2026-01-02', to: '2026-02-03' });
      expect(screen.getByLabelText('items.fromDate').value).toBe('2026-01-02');
      expect(screen.getByLabelText('items.toDate').value).toBe('2026-02-03');
      expect(screen.queryByRole('button', { name: /items.anyDate/ })).toBeNull();
    });
    it('fills last month to today when both dates are empty, one field at a time', () => {
      freezeDate();
      const p = mkProps();
      const { rerender } = render(<SearchBar {...p} f={{ ...base }} />);
      expect(p.set).toHaveBeenCalledTimes(1);
      expect(p.set).toHaveBeenLastCalledWith('from', DEF.from);
      rerender(<SearchBar {...p} f={{ ...base, from: DEF.from }} />);
      expect(p.set).toHaveBeenCalledTimes(2);
      expect(p.set).toHaveBeenLastCalledWith('to', DEF.to);
      rerender(<SearchBar {...p} f={{ ...base, ...DEF }} />);
      expect(p.set).toHaveBeenCalledTimes(2);
    });
    it('keeps dates the user already has', () => {
      const p = setup({ ...base, from: '2026-01-02', to: '2026-02-03' });
      expect(p.set).not.toHaveBeenCalled();
    });
    it('lets the user pick their own dates', () => {
      const p = setup({ ...base, from: '2026-01-02', to: '2026-02-03' });
      fireEvent.change(screen.getByLabelText('items.fromDate'), { target: { value: '2026-01-05' } });
      expect(p.set).toHaveBeenCalledWith('from', '2026-01-05');
      fireEvent.change(screen.getByLabelText('items.toDate'), { target: { value: '2026-02-10' } });
      expect(p.set).toHaveBeenCalledWith('to', '2026-02-10');
    });
    it('does not allow To before From, or dates after today', () => {
      freezeDate();
      setup({ ...base, from: '2026-10-01', to: '2026-11-01' });
      expect(screen.getByLabelText('items.toDate').min).toBe('2026-10-01');
      expect(screen.getByLabelText('items.toDate').max).toBe(DEF.to);
      expect(screen.getByLabelText('items.fromDate').max).toBe('2026-11-01');
    });
  });

  describe('near me', () => {
    it('is a dropdown with the radius choices', () => {
      setup();
      const sel = screen.getByLabelText('items.nearMe');
      expect(sel.tagName).toBe('SELECT');
      expect(sel.querySelectorAll('option').length).toBe(7);
    });
    it('saves the radius first, then asks for the location when it is off', () => {
      const p = mkProps();
      const { rerender } = render(<SearchBar {...p} f={{ ...base, from: DEF.from, to: DEF.to }} />);
      fireEvent.change(screen.getByLabelText('items.nearMe'), { target: { value: '25' } });
      expect(p.set).toHaveBeenCalledWith('radiusKm', '25');
      expect(p.locate).not.toHaveBeenCalled();
      rerender(<SearchBar {...p} f={{ ...base, from: DEF.from, to: DEF.to, radiusKm: '25' }} />);
      expect(p.locate).toHaveBeenCalledTimes(1);
    });
    it('asks for the location straight away when that radius is already saved', () => {
      const p = setup({ ...base, from: DEF.from, to: DEF.to, radiusKm: '5' });
      fireEvent.change(screen.getByLabelText('items.nearMe'), { target: { value: '5' } });
      expect(p.locate).toHaveBeenCalledTimes(1);
    });
    it('changes the radius while the location is on', () => {
      const p = setup({ ...base, lat: '23.7', lng: '90.4', radiusKm: '5' });
      expect(screen.getByLabelText('items.nearMe').value).toBe('5');
      fireEvent.change(screen.getByLabelText('items.nearMe'), { target: { value: '25' } });
      expect(p.set).toHaveBeenCalledWith('radiusKm', '25');
      expect(p.locate).not.toHaveBeenCalled();
    });
    it('turns the location off when Near me is picked again', () => {
      const p = setup({ ...base, lat: '23.7', lng: '90.4', radiusKm: '5' });
      fireEvent.change(screen.getByLabelText('items.nearMe'), { target: { value: '' } });
      expect(p.clearLocation).toHaveBeenCalled();
    });
  });

  describe('Clear button', () => {
    it('is hidden when nothing is filtered', () => {
      setup();
      expect(screen.queryByRole('button', { name: 'items.clear' })).toBeNull();
    });
    it('is hidden while the dates are still the default range', () => {
      freezeDate();
      setup({ ...base, ...DEF });
      expect(screen.queryByRole('button', { name: 'items.clear' })).toBeNull();
    });
    it('shows once the user changes a date, and clears everything', () => {
      freezeDate();
      const p = setup({ ...base, from: '2026-10-01', to: DEF.to });
      fireEvent.click(screen.getByRole('button', { name: /items.clear/ }));
      expect(p.clearAll).toHaveBeenCalled();
    });
    it('clears all filters', () => {
      const p = setup({ ...base, category: 'keys' });
      fireEvent.click(screen.getAllByRole('button', { name: /items.clear/ }).at(-1));
      expect(p.clearAll).toHaveBeenCalled();
    });
    it('puts the default dates back after the filters are cleared', () => {
      freezeDate();
      const p = mkProps();
      const f = { ...base, category: 'keys', from: '2026-01-02', to: '2026-02-03' };
      const { rerender } = render(<SearchBar {...p} f={f} />);
      fireEvent.click(screen.getAllByRole('button', { name: /items.clear/ }).at(-1));
      p.set.mockClear();
      rerender(<SearchBar {...p} f={{ ...base }} />);
      expect(p.set).toHaveBeenLastCalledWith('from', DEF.from);
      rerender(<SearchBar {...p} f={{ ...base, from: DEF.from }} />);
      expect(p.set).toHaveBeenLastCalledWith('to', DEF.to);
    });
  });
});