/**
 * A person's photo. People without one get one of the dummy photos in /avatars (the same one every time, picked by their
 * user id) until they or an admin upload theirs (Profile, or Access Management → Add user).
 */
const DUMMY_COUNT = 9;

export const photoUrl = (userId: number, photo?: string | null) => photo || `/avatars/dummy-${(Math.abs(userId) % DUMMY_COUNT) + 1}.jpg`;

export function UserPhoto({ userId, name, photo, size = 40, className = "" }: { userId: number; name: string; photo?: string | null; size?: number; className?: string }) {
    return <img src={photoUrl(userId, photo)} alt={name} width={size} height={size} loading="lazy" className={`shrink-0 rounded-full object-cover ${className}`} style={{ width: size, height: size }} />;
}
