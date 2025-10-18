export function ShapeDeco() {
    return (
        <div 
            className="absolute -z-0"
            style={{ top: '2vh', left: '-5vw' }}
            aria-hidden="true"
        >
            <svg width="404" height="404" viewBox="0 0 404 404" fill="none" xmlns="http://www.w3.org/2000/svg">
                <g opacity="0.5" filter="url(#filter0_f_1_2)">
                    <circle cx="202" cy="202" r="200" fill="url(#paint0_radial_1_2)"/>
                </g>
                <defs>
                    <filter id="filter0_f_1_2" x="-200" y="-200" width="804" height="804" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
                        <feFlood floodOpacity="0" result="BackgroundImageFix"/>
                        <feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
                        <feGaussianBlur stdDeviation="100" result="effect1_foregroundBlur_1_2"/>
                    </filter>
                    <radialGradient id="paint0_radial_1_2" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(202 202) rotate(90) scale(200)">
                        <stop stopColor="#F550A3" stopOpacity="0.5"/>
                        <stop offset="1" stopColor="#FF6B00" stopOpacity="0"/>
                    </radialGradient>
                </defs>
            </svg>
        </div>
    );
}
