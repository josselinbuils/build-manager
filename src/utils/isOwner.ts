import { SESSION_URL } from '../constants.ts';
import { Logger } from '../Logger.ts';

/** Whether these cookies hold a session of the portfolio, which checks it. */
export async function isOwner(cookie = ''): Promise<boolean> {
  try {
    const response = await fetch(SESSION_URL, { headers: { cookie } });
    const session = (await response.json()) as { isSignedIn?: boolean };

    return session.isSignedIn === true;
  } catch (error) {
    Logger.error(String((error as Error).stack ?? error));
    return false;
  }
}
