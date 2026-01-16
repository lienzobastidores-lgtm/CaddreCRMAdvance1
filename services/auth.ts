
import { TeamRole } from "../types";

const USER_KEY = 'lienzo_user';
const SESSION_KEY = 'lienzo_session';
const TEAM_KEY = 'lienzo_team';

export interface User {
  username: string;
  email: string;
  password?: string;
  role?: TeamRole; // Added Role support
}

export const auth = {
  // Check if a user is already registered in the system
  hasRegisteredUser: (): boolean => {
    return localStorage.getItem(USER_KEY) !== null;
  },

  register: (user: User) => {
    // Default to Gerencia if it's the first user, otherwise respect passed role or default
    if (!user.role) user.role = 'Gerencia';
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    auth.login(user.email, user.password || '');
  },

  login: (identifier: string, password: string): boolean => {
    const cleanIdentifier = identifier.trim().toLowerCase();
    const cleanPassword = password.trim();

    // 1. Check Main Admin User
    const storedUserStr = localStorage.getItem(USER_KEY);
    if (storedUserStr) {
        const storedUser = JSON.parse(storedUserStr);
        // Admin match check
        const isEmailMatch = storedUser.email && storedUser.email.toLowerCase() === cleanIdentifier;
        const isUserMatch = storedUser.username && storedUser.username.toLowerCase() === cleanIdentifier;
        
        if ((isEmailMatch || isUserMatch) && storedUser.password === cleanPassword) {
            localStorage.setItem(SESSION_KEY, JSON.stringify(storedUser)); 
            return true;
        }
    }

    // 2. Check Team Members
    const teamStr = localStorage.getItem(TEAM_KEY);
    if (teamStr) {
        const team: any[] = JSON.parse(teamStr);
        // Robust matching for team members
        const member = team.find(m => 
            m.email.toLowerCase().trim() === cleanIdentifier && 
            m.password === cleanPassword
        );
        
        if (member) {
            const sessionUser: User = {
                username: member.fullName,
                email: member.email,
                role: member.role,
                password: member.password // Store password in session for profile editing
            };
            localStorage.setItem(SESSION_KEY, JSON.stringify(sessionUser));
            return true;
        }
    }

    return false;
  },

  logout: () => {
    localStorage.removeItem(SESSION_KEY);
    // Removed window.location.reload() to allow React state to handle the view switch
  },

  isAuthenticated: (): boolean => {
    return localStorage.getItem(SESSION_KEY) !== null;
  },

  getUser: (): User | null => {
    const u = localStorage.getItem(SESSION_KEY); // Get from session first
    if (u) return JSON.parse(u);
    
    // Fallback to registered user if no session (legacy behavior)
    const main = localStorage.getItem(USER_KEY);
    return main ? JSON.parse(main) : null;
  },

  updateUser: (user: User) => {
    // 1. Update the Active Session
    localStorage.setItem(SESSION_KEY, JSON.stringify(user));

    // 2. Determine WHERE to save the permanent data (Admin vs Team)
    let isTeamMember = false;
    const teamStr = localStorage.getItem(TEAM_KEY);
    
    if (teamStr) {
        const team: any[] = JSON.parse(teamStr);
        // Find member by email. 
        // NOTE: This relies on the email NOT changing during the profile update if it's a team member.
        const index = team.findIndex((m: any) => m.email.toLowerCase() === user.email.toLowerCase());
        
        if (index >= 0) {
            // It IS a team member. Update their specific record.
            isTeamMember = true;
            team[index] = { 
                ...team[index], 
                fullName: user.username, // Map username back to fullName
                password: user.password 
                // We do NOT update role or email here to prevent privilege escalation or breaking links
            };
            localStorage.setItem(TEAM_KEY, JSON.stringify(team));
        }
    }

    // 3. If NOT a team member, it must be the Main Admin (lienzo_user)
    if (!isTeamMember) {
         // Only update the main user if it matches the main user's email or if we are the main user
         const mainStr = localStorage.getItem(USER_KEY);
         if (mainStr) {
             const mainUser = JSON.parse(mainStr);
             // Safety check: only update if email matches or we are sure
             if (mainUser.email === user.email) {
                 localStorage.setItem(USER_KEY, JSON.stringify(user));
             }
         }
    }
  },
  
  // Helper to check current role
  getCurrentRole: (): TeamRole => {
      const u = auth.getUser();
      return u?.role || 'Gerencia'; // Default to admin rights if undefined
  }
};
