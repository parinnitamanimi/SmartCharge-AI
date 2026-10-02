import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  collection,
  query,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, DEFAULT_ADMIN_EMAIL, handleFirestoreError, OperationType } from '../services/firebase';
import { UserProfile, EVProfile, AppNotification, UserRole } from '../types';
import { seedStationsIfEmpty, seedGridDataIfEmpty } from '../services/demoData';

interface AuthContextType {
  currentUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  evProfile: EVProfile | null;
  loading: boolean;
  isAdmin: boolean;
  unreadNotificationsCount: number;
  login: (email: string, pass: string) => Promise<void>;
  register: (name: string, email: string, pass: string, phone?: string, evData?: Partial<EVProfile>) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updateEVProfile: (evData: Partial<EVProfile>) => Promise<void>;
  updateUserProfile: (profileData: Partial<UserProfile>) => Promise<void>;
  switchRoleForDemo: (role: UserRole) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [evProfile, setEvProfile] = useState<EVProfile | null>(null);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [demoRoleOverride, setDemoRoleOverride] = useState<UserRole | null>(null);

  // Initialize demo data if collections are empty on first run
  useEffect(() => {
    seedStationsIfEmpty();
    seedGridDataIfEmpty();
  }, []);

  // Listen to Auth State
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);

      if (!user) {
        setUserProfile(null);
        setEvProfile(null);
        setUnreadNotificationsCount(0);
        setLoading(false);
        return;
      }

      // Log verified Firebase Auth user details in development mode
      console.log('[SmartCharge AI Auth] Verified Firebase User Session:');
      console.log('  -> UID:', user.uid);
      console.log('  -> Email:', user.email);
      console.log('  -> Display Name:', user.displayName);
      console.log('  -> Target Firebase Project:', auth.app.options.projectId);
      console.log('  -> Target Auth Domain:', auth.app.options.authDomain);
      console.log('  -> Provider ID:', user.providerData?.[0]?.providerId || 'firebase');

      try {
        const userDocRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userDocRef);

        const isAdminEmail = user.email?.toLowerCase() === DEFAULT_ADMIN_EMAIL.toLowerCase();

        if (userSnap.exists()) {
          const profile = userSnap.data() as UserProfile;
          // Synchronize admin role if user email matches authorized admin
          if (isAdminEmail && profile.role !== 'admin') {
            await setDoc(userDocRef, { ...profile, role: 'admin' }, { merge: true });
            profile.role = 'admin';
          }
          setUserProfile(profile);

          // Fetch EV Profile if exists
          if (profile.evId) {
            const evSnap = await getDoc(doc(db, 'evProfiles', profile.evId));
            if (evSnap.exists()) {
              setEvProfile(evSnap.data() as EVProfile);
            }
          }
        } else {
          // Create initial user profile
          const initialRole: UserRole = isAdminEmail ? 'admin' : 'user';
          const defaultEvId = `ev-${user.uid}`;
          const newProfile: UserProfile = {
            uid: user.uid,
            name: user.displayName || user.email?.split('@')[0] || 'EV Driver',
            email: user.email || '',
            phone: user.phoneNumber || '',
            role: initialRole,
            createdAt: new Date().toISOString(),
            photoURL: user.photoURL || '',
            evId: defaultEvId,
          };
          await setDoc(userDocRef, newProfile);
          setUserProfile(newProfile);

          // Create starter EV profile
          const starterEV: EVProfile = {
            evId: defaultEvId,
            userId: user.uid,
            vehicleName: 'Tata Nexon EV Max',
            batteryCapacity: 40.5,
            currentSOC: 38,
            targetSOC: 90,
            maxChargingPower: 50,
            chargerType: 'DC Fast',
            batteryVoltage: 400,
            preferredChargingTime: '22:00',
            requiredDepartureTime: '07:30',
            chargingUrgency: 'normal',
            updatedAt: new Date().toISOString(),
          };
          await setDoc(doc(db, 'evProfiles', defaultEvId), starterEV);
          setEvProfile(starterEV);
        }
      } catch (err) {
        console.error('Error fetching or creating user profile:', err);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  // Listen to EV Profile changes in real-time
  useEffect(() => {
    if (!currentUser || !userProfile?.evId) return;

    const evDocRef = doc(db, 'evProfiles', userProfile.evId);
    const unsubEV = onSnapshot(
      evDocRef,
      (snapshot) => {
        if (snapshot.exists()) {
          setEvProfile(snapshot.data() as EVProfile);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `evProfiles/${userProfile.evId}`);
      }
    );

    return () => unsubEV();
  }, [currentUser, userProfile?.evId]);

  // Listen to Unread Notifications
  useEffect(() => {
    if (!currentUser) {
      setUnreadNotificationsCount(0);
      return;
    }

    const notifQuery = query(
      collection(db, 'notifications'),
      where('userId', '==', currentUser.uid),
      where('read', '==', false)
    );

    const unsubNotif = onSnapshot(
      notifQuery,
      (snapshot) => {
        setUnreadNotificationsCount(snapshot.size);
      },
      (error) => {
        console.warn('Notifications snapshot note:', error.message);
      }
    );

    return () => unsubNotif();
  }, [currentUser]);

  const login = async (email: string, pass: string) => {
    await signInWithEmailAndPassword(auth, email, pass);
  };

  const register = async (
    name: string,
    email: string,
    pass: string,
    phone?: string,
    evData?: Partial<EVProfile>
  ) => {
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    const user = cred.user;

    const isAdminEmail = email.toLowerCase() === DEFAULT_ADMIN_EMAIL.toLowerCase();
    const role: UserRole = isAdminEmail ? 'admin' : 'user';
    const evId = `ev-${user.uid}`;

    const profile: UserProfile = {
      uid: user.uid,
      name,
      email,
      phone: phone || '',
      role,
      createdAt: new Date().toISOString(),
      evId,
    };

    await setDoc(doc(db, 'users', user.uid), profile);
    setUserProfile(profile);

    const defaultEvProfile: EVProfile = {
      evId,
      userId: user.uid,
      vehicleName: evData?.vehicleName || 'Tata Nexon EV Max',
      batteryCapacity: evData?.batteryCapacity || 40.5,
      currentSOC: evData?.currentSOC ?? 35,
      targetSOC: evData?.targetSOC ?? 90,
      maxChargingPower: evData?.maxChargingPower || 50,
      chargerType: evData?.chargerType || 'DC Fast',
      batteryVoltage: evData?.batteryVoltage || 400,
      preferredChargingTime: evData?.preferredChargingTime || '22:00',
      requiredDepartureTime: evData?.requiredDepartureTime || '07:30',
      chargingUrgency: evData?.chargingUrgency || 'normal',
      updatedAt: new Date().toISOString(),
    };

    await setDoc(doc(db, 'evProfiles', evId), defaultEvProfile);
    setEvProfile(defaultEvProfile);
  };

  const loginWithGoogle = async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    const user = cred.user;
    console.log('[SmartCharge AI Auth] Google Sign-In Successful!');
    console.log('  -> Firebase Auth User UID:', user.uid);
    console.log('  -> Firebase Auth User Email:', user.email);
    console.log('  -> Target Firebase Project:', auth.app.options.projectId);
    console.log('  -> Target Auth Domain:', auth.app.options.authDomain);
  };

  const logout = async () => {
    await signOut(auth);
    setDemoRoleOverride(null);
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  };

  const updateEVProfile = async (evData: Partial<EVProfile>) => {
    if (!currentUser || !evProfile) return;
    const updated: EVProfile = {
      ...evProfile,
      ...evData,
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'evProfiles', evProfile.evId), updated, { merge: true });
    setEvProfile(updated);
  };

  const updateUserProfile = async (profileData: Partial<UserProfile>) => {
    if (!currentUser || !userProfile) return;
    const updated: UserProfile = {
      ...userProfile,
      ...profileData,
    };
    await setDoc(doc(db, 'users', userProfile.uid), updated, { merge: true });
    setUserProfile(updated);
  };

  const switchRoleForDemo = (role: UserRole) => {
    setDemoRoleOverride(role);
  };

  const effectiveRole = demoRoleOverride || userProfile?.role || 'user';
  const isAdmin = effectiveRole === 'admin';

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        userProfile: userProfile ? { ...userProfile, role: effectiveRole } : null,
        evProfile,
        loading,
        isAdmin,
        unreadNotificationsCount,
        login,
        register,
        loginWithGoogle,
        logout,
        resetPassword,
        updateEVProfile,
        updateUserProfile,
        switchRoleForDemo,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
