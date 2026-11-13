import { useEffect, useState } from "react";

export const useToday = () => {
  const [today, setToday] = useState(() => new Date());

  useEffect(() => {
    const interval = window.setInterval(() => {
      const nextToday = new Date();
      setToday((currentToday) =>
        currentToday.toDateString() === nextToday.toDateString() ? currentToday : nextToday,
      );
    }, 60_000);

    return () => window.clearInterval(interval);
  }, []);

  return today;
};
