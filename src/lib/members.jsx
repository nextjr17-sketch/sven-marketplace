import { createContext, useContext, useEffect, useState } from 'react';
import { membersCol, onSnapshot, upsertMember } from './firestore';
import { DEFAULT_MEMBERS } from './config';

const MembersContext = createContext({ members: [], loading: true });

export function MembersProvider({ children }) {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [seeded, setSeeded] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(membersCol(), async (snap) => {
      const list = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() }));

      // Seed default members if empty (first run)
      if (list.length === 0 && !seeded) {
        setSeeded(true);
        try {
          await Promise.all(DEFAULT_MEMBERS.map(m => upsertMember(m)));
        } catch (e) {
          console.error('Seed members failed:', e);
        }
        return;
      }

      list.sort((a, b) => {
        if (a.role === 'manager' && b.role !== 'manager') return -1;
        if (a.role !== 'manager' && b.role === 'manager') return 1;
        return (a.name || '').localeCompare(b.name || '');
      });
      setMembers(list);
      setLoading(false);
    });
    return unsub;
  }, [seeded]);

  return (
    <MembersContext.Provider value={{ members, loading }}>
      {children}
    </MembersContext.Provider>
  );
}

export function useMembers() {
  return useContext(MembersContext);
}

export function useMember(id) {
  const { members } = useMembers();
  return members.find(m => m.id === id) || null;
}
