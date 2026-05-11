import { createContext, useContext, useEffect, useState } from 'react';
import { WORKSPACE_PASSWORD } from './config';

const SeatContext = createContext(null);

const SEAT_KEY = 'sven_active_seat_v1';
const PASS_KEY = 'sven_pass_ok_v1';

export function SeatProvider({ children }) {
  const [seatId, setSeatId] = useState(() => localStorage.getItem(SEAT_KEY) || null);
  const [passOk, setPassOk] = useState(() => {
    if (!WORKSPACE_PASSWORD) return true;
    return localStorage.getItem(PASS_KEY) === WORKSPACE_PASSWORD;
  });

  const selectSeat = (id) => {
    setSeatId(id);
    if (id) localStorage.setItem(SEAT_KEY, id);
    else localStorage.removeItem(SEAT_KEY);
  };

  const tryPassword = (pwd) => {
    if (!WORKSPACE_PASSWORD) return true;
    if (pwd === WORKSPACE_PASSWORD) {
      localStorage.setItem(PASS_KEY, pwd);
      setPassOk(true);
      return true;
    }
    return false;
  };

  const lock = () => {
    localStorage.removeItem(PASS_KEY);
    localStorage.removeItem(SEAT_KEY);
    setPassOk(!WORKSPACE_PASSWORD);
    setSeatId(null);
  };

  return (
    <SeatContext.Provider value={{ seatId, selectSeat, passOk, tryPassword, lock }}>
      {children}
    </SeatContext.Provider>
  );
}

export function useSeat() {
  return useContext(SeatContext);
}
