export function ShapeDeco() {
    return (
        <>
            <div 
                className="absolute"
                style={{ top: '2vh', left: '-5vw', zIndex: 0 }}
                aria-hidden="true"
            >
                <div 
                    style={{
                        width: '215px',
                        height: '252px',
                        borderRadius: '50%',
                        background: '#FF87CF',
                        filter: 'blur(100px)',
                    }}
                />
            </div>
            <div 
                className="absolute"
                style={{ top: '-10vh', right: '-5vw', zIndex: 0 }}
                aria-hidden="true"
            >
                <div 
                    style={{
                        width: '197.283px',
                        height: '497.344px',
                        transform: 'rotate(35.943deg)',
                        borderRadius: '497.344px',
                        background: '#9CA0FB',
                        filter: 'blur(100px)',
                    }}
                />
            </div>
            <div
                className="absolute"
                style={{ top: '30vh', left: '-111px', zIndex: 0 }}
                aria-hidden="true"
            >
                <div
                    style={{
                        width: '206.604px',
                        height: '528.809px',
                        transform: 'rotate(18.165deg)',
                        borderRadius: '528.809px',
                        opacity: 0.6,
                        background: '#BDEBFF',
                        filter: 'blur(50px)',
                    }}
                />
            </div>
            <div
                className="absolute"
                style={{ top: '35vh', right: '-200px', zIndex: 0 }}
                aria-hidden="true"
            >
                <div
                    style={{
                        width: '400px',
                        height: '400px',
                        borderRadius: '400px',
                        opacity: 0.4,
                        background: '#FF2DAB',
                        filter: 'blur(150px)',
                    }}
                />
            </div>
        </>
    );
}
