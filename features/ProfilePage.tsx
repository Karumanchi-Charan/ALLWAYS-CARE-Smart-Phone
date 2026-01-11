import React, { useState, useEffect } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { UserDetails } from './profile/UserDetails';
import { ProfileEmergencyContacts } from './profile/ProfileEmergencyContacts';
import { PersonalEmergencyInfo } from './profile/PersonalEmergencyInfo';
import { MedicalHistory } from './profile/MedicalHistory';

interface UserData {
    name: string;
    mobile: string;
    age: string;
    bloodGroup: string;
    dob: string;
}

const ProfilePage: React.FC = () => {
    const { t } = useLanguage();
    const [user, setUser] = useState<UserData | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        try {
            // Standardizing keys to match App.tsx, Login.tsx, and Register.tsx
            const token = localStorage.getItem('allwayscare-user-token');
            const storedUsers = localStorage.getItem('allwayscare-users');
            if (token && storedUsers) {
                const users = JSON.parse(storedUsers);
                const currentUser = users.find((u: UserData) => u.mobile === token);
                if (currentUser) {
                    setUser(currentUser);
                }
            }
        } catch (error) {
            console.error("Failed to load user data", error);
        } finally {
            setIsLoading(false);
        }
    }, []);

    if (isLoading) {
        return <div className="text-center p-10 font-bold animate-pulse">Loading Profile...</div>;
    }

    if (!user) {
        return (
            <div className="text-center p-10 bg-white rounded-3xl border shadow-sm">
                <div className="text-4xl mb-4">👤</div>
                <h2 className="text-xl font-black text-slate-800">Profile Not Found</h2>
                <p className="text-slate-500 mt-2">Please log out and log in again to sync your data.</p>
            </div>
        );
    }

    return (
        <div className="max-w-7xl mx-auto animate-fade-in space-y-8">
            <div>
                <h1 className="text-3xl font-bold text-slate-800 tracking-tight">{t('sidebar.myProfile')}</h1>
                <p className="mt-1 text-lg text-slate-600">Manage your health profile and emergency preferences.</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-1 space-y-8">
                    <UserDetails user={user} />
                    <PersonalEmergencyInfo userMobile={user.mobile} />
                </div>
                <div className="lg:col-span-2 space-y-8">
                    <ProfileEmergencyContacts />
                    <MedicalHistory userMobile={user.mobile} />
                </div>
            </div>
        </div>
    );
};

export default ProfilePage;