import Image from 'next/image';

export default function NuhireLogo() {
  return (
    <div className="flex shrink-0 items-end">
      <Image src="/nuhire_husky.png" alt="" width={48} height={48} priority className="-mr-1" />
      <span className="text-[32px] font-bold leading-none tracking-[-1.6px]">
        <span className="text-neu-red">NU</span>
        <span className="font-normal text-gray-900">Hire</span>
      </span>
    </div>
  );
}
