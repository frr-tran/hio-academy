export function ShapeDeco() {
    return (
        <>
            <div 
                className="absolute -z-10"
                style={{ top: '2vh', left: '-5vw' }}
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
                className="absolute -z-10"
                style={{ top: '-10vh', right: '-5vw' }}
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
        </>
    );
}
